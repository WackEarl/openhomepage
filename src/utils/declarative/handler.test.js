import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { httpProxy, getServiceWidget, loadDefinition, logger } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
  loadDefinition: vi.fn(),
  logger: { debug: vi.fn(), error: vi.fn() },
}));

vi.mock("utils/logger", () => ({ default: () => logger }));
vi.mock("utils/config/service-helpers", () => ({ default: getServiceWidget }));
vi.mock("utils/proxy/http", () => ({ httpProxy }));
vi.mock("./definition", async (importOriginal) => ({ ...(await importOriginal()), loadDefinition }));

import { DefinitionError, validateDefinition } from "./definition";
import declarativeProxyHandler, { buildRequestUrl, parseBaseUrl } from "./handler";
import { clearTokenCache } from "./login";

const SECRET = "very-secret-value";

const definition = validateDefinition(
  {
    schemaVersion: 1,
    id: "demo",
    auth: { type: "bearer", token: "{key}" },
    headers: { "X-Client": "homepage" },
    requests: {
      stats: { path: "/api/stats/{node}", query: { limit: 1, user: "{user}" } },
      info: { path: "/api/info", method: "POST", body: { node: "{node}" } },
    },
    fields: {
      total: { label: "Total", source: "stats", path: "$.total", format: "number" },
      first: { source: "stats", path: "$.items[0].name" },
      version: { source: "info", path: "$.version" },
      missing: { source: "info", path: "$.nope" },
    },
  },
  "demo",
);

function json(value) {
  return [200, "application/json", Buffer.from(JSON.stringify(value))];
}

function request(query = { group: "g", service: "s", index: "0" }) {
  return { query };
}

describe("utils/declarative/handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    loadDefinition.mockReturnValue(definition);
    getServiceWidget.mockResolvedValue({
      type: "demo",
      url: "https://svc.example:8443/base/",
      key: SECRET,
      node: "a/b",
      user: "me & you",
    });
    httpProxy.mockImplementation(async (url) =>
      url.includes("/api/stats/") ? json({ total: 42, items: [{ name: "n1" }] }) : json({ version: "1.2.3" }),
    );
  });

  it("runs all requests server-side and returns only spec and values", async () => {
    const res = createMockRes();
    await declarativeProxyHandler(request(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      spec: {
        defaultFields: ["total", "first", "version", "missing"],
        refreshInterval: 10000,
        fields: { total: { label: "Total", format: "number" }, first: {}, version: {}, missing: {} },
      },
      values: { total: 42, first: "n1", version: "1.2.3", missing: null },
    });
    expect(JSON.stringify(res.body)).not.toContain(SECRET);
    expect(JSON.stringify(res.body)).not.toContain("svc.example");
  });

  it("builds requests against the service url with encoded templates, auth and no redirects", async () => {
    await declarativeProxyHandler(request(), createMockRes());

    expect(httpProxy).toHaveBeenCalledTimes(2);
    const [statsUrl, statsParams] = httpProxy.mock.calls.find(([url]) => url.includes("/stats/"));
    expect(statsUrl).toBe("https://svc.example:8443/base/api/stats/a%2Fb?limit=1&user=me+%26+you");
    expect(statsParams).toEqual({
      method: "GET",
      maxRedirects: 0,
      headers: { Accept: "application/json", "X-Client": "homepage", Authorization: `Bearer ${SECRET}` },
    });

    const [infoUrl, infoParams] = httpProxy.mock.calls.find(([url]) => url.includes("/info"));
    expect(infoUrl).toBe("https://svc.example:8443/base/api/info");
    expect(infoParams.method).toBe("POST");
    expect(infoParams.maxRedirects).toBe(0);
    expect(infoParams.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(infoParams.body)).toEqual({ node: "a/b" });
  });

  it("maps HTTP errors to the upstream status with only the hostname", async () => {
    httpProxy.mockResolvedValueOnce([401, "application/json", Buffer.from(`{"token":"${SECRET}"}`)]);
    const res = createMockRes();
    await declarativeProxyHandler(request(), res);

    expect(res.statusCode).toBe(401);
    expect(res.body.error.message).toMatch(/returned HTTP 401/);
    expect(res.body.error.url).toBe("svc.example (see logs for details)");
    expect(JSON.stringify(res.body)).not.toContain(SECRET);
  });

  it("treats rejected requests as 502", async () => {
    httpProxy.mockRejectedValueOnce([500, new Error("Max redirects exceeded.")]);
    const res = createMockRes();
    await declarativeProxyHandler(request(), res);

    expect(res.statusCode).toBe(502);
    expect(res.body.error.message).toMatch(/failed/);
  });

  it("rejects non-JSON responses", async () => {
    httpProxy.mockResolvedValue([200, "text/html", Buffer.from("<html>")]);
    const res = createMockRes();
    await declarativeProxyHandler(request(), res);

    expect(res.statusCode).toBe(502);
    expect(res.body.error.message).toMatch(/did not return JSON/);
  });

  it("reports definition and option problems without values", async () => {
    getServiceWidget.mockResolvedValue({ type: "demo", url: "https://svc.example", key: SECRET });
    const res = createMockRes();
    await declarativeProxyHandler(request(), res);

    expect(res.statusCode).toBe(500);
    expect(res.body.error.message).toBe('Widget definition "demo": missing widget option "node"');
    expect(httpProxy).not.toHaveBeenCalled();

    loadDefinition.mockImplementation(() => {
      throw new DefinitionError("schemaVersion must be 1");
    });
    const res2 = createMockRes();
    await declarativeProxyHandler(request(), res2);
    expect(res2.statusCode).toBe(500);
    expect(res2.body.error.message).toBe('Widget definition "demo": schemaVersion must be 1');
  });

  it("rejects missing or non-http service urls", async () => {
    for (const url of [undefined, "svc.example", "file:///etc/passwd", "javascript:alert(1)"]) {
      getServiceWidget.mockResolvedValue({ type: "demo", url, key: SECRET, node: "n", user: "u" });
      const res = createMockRes();

      await declarativeProxyHandler(request(), res);
      expect(res.statusCode).toBe(500);
      expect(res.body.error.message).toMatch(/must be an absolute http\(s\) URL/);
    }
    expect(httpProxy).not.toHaveBeenCalled();
  });

  it("returns 400 without a service", async () => {
    const res = createMockRes();
    await declarativeProxyHandler(request({}), res);
    expect(res.statusCode).toBe(400);
  });

  it("keeps every request on the origin of the service url", () => {
    const base = parseBaseUrl("http://svc.example:8080/sub");
    expect(buildRequestUrl(base, { path: "/api" }, {}).toString()).toBe("http://svc.example:8080/sub/api");
    // encoded options cannot escape the path
    expect(buildRequestUrl(base, { path: "/{x}" }, { x: "@evil.example/x" }).origin).toBe("http://svc.example:8080");
    expect(buildRequestUrl(base, { path: "/{x}" }, { x: "//evil.example" }).toString()).toBe(
      "http://svc.example:8080/sub/%2F%2Fevil.example",
    );
    // defence in depth if validation were bypassed
    expect(() => buildRequestUrl(parseBaseUrl("http://svc.example"), { path: "//evil.example/x" }, {})).toThrow(
      "must not change the host",
    );
  });

  describe("login auth", () => {
    const TOKEN = "session-token-123";
    const loginDefinition = validateDefinition(
      {
        schemaVersion: 1,
        id: "demo",
        auth: {
          type: "login",
          request: { path: "/api/login", body: { identity: "{username}", password: "{password}" } },
        },
        requests: { stats: { path: "/api/stats" } },
        fields: { total: { path: "$.total" } },
      },
      "demo",
    );
    let tokens;
    let rejected;

    beforeEach(() => {
      clearTokenCache();
      tokens = [TOKEN, "second-token"];
      rejected = new Set();
      loadDefinition.mockReturnValue(loginDefinition);
      getServiceWidget.mockResolvedValue({ type: "demo", url: "https://svc.example", username: "u", password: SECRET });
      httpProxy.mockImplementation(async (url, params) => {
        if (url.endsWith("/api/login")) return json({ token: tokens.shift() });
        const token = params.headers.Authorization?.replace("Bearer ", "");
        if (rejected.has(token)) return [401, "application/json", Buffer.from("{}")];
        return json({ total: 7 });
      });
    });

    const loginCalls = () => httpProxy.mock.calls.filter(([url]) => url.endsWith("/api/login"));

    it("logs in server-side, uses the token as header and never returns it", async () => {
      const res = createMockRes();
      await declarativeProxyHandler(request(), res);

      expect(res.statusCode).toBe(200);
      expect(res.body.values).toEqual({ total: 7 });
      expect(JSON.stringify(res.body)).not.toContain(TOKEN);
      expect(JSON.stringify(res.body)).not.toContain(SECRET);

      const [, loginParams] = loginCalls()[0];
      expect(loginParams.method).toBe("POST");
      expect(loginParams.maxRedirects).toBe(0);
      expect(JSON.parse(loginParams.body)).toEqual({ identity: "u", password: SECRET });
      const [, statsParams] = httpProxy.mock.calls.find(([url]) => url.endsWith("/api/stats"));
      expect(statsParams.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });

    it("reuses the cached token on the next refresh", async () => {
      await declarativeProxyHandler(request(), createMockRes());
      await declarativeProxyHandler(request(), createMockRes());

      expect(loginCalls()).toHaveLength(1);
    });

    it("logs in again once when the token is rejected", async () => {
      await declarativeProxyHandler(request(), createMockRes());
      rejected.add(TOKEN);

      const res = createMockRes();
      await declarativeProxyHandler(request(), res);

      expect(res.statusCode).toBe(200);
      expect(res.body.values).toEqual({ total: 7 });
      expect(loginCalls()).toHaveLength(2);
    });

    it("gives up after one re-login", async () => {
      rejected.add(TOKEN);
      rejected.add("second-token");

      const res = createMockRes();
      await declarativeProxyHandler(request(), res);

      expect(res.statusCode).toBe(401);
      expect(loginCalls()).toHaveLength(2);
      expect(httpProxy.mock.calls.filter(([url]) => url.endsWith("/api/stats"))).toHaveLength(2);
    });

    it("reports failed logins without the response body", async () => {
      httpProxy.mockImplementation(async () => [400, "application/json", Buffer.from(`{"echo":"${SECRET}"}`)]);

      const res = createMockRes();
      await declarativeProxyHandler(request(), res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toEqual({
        message: "Login failed with HTTP 400",
        url: "svc.example (see logs for details)",
      });
      expect(JSON.stringify(res.body)).not.toContain(SECRET);
    });
  });
});

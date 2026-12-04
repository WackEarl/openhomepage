import { beforeEach, describe, expect, it, vi } from "vitest";

import { validateDefinition } from "./definition";
import { clearTokenCache, getToken, invalidateToken, loginHeaders, needsRelogin, tokenCacheKey } from "./login";
import { TemplateError } from "./template";

const definition = validateDefinition(
  {
    schemaVersion: 1,
    id: "demo",
    auth: {
      type: "login",
      request: { path: "/api/login", body: { identity: "{username}", password: "{password}" } },
      token: "$.data.token",
      ttl: 60,
      retryIfEmpty: { source: "list", path: "$.items" },
    },
    requests: { list: { path: "/api/list" }, other: { path: "/api/other" } },
    fields: { total: { source: "list", path: "$.total" } },
  },
  "demo",
);

const base = new URL("https://svc.example/sub");
const options = { url: base.toString(), username: "u", password: "p" };

function loginOk(token = "tok-1") {
  return vi.fn(async () => ({ status: 200, json: { data: { token } } }));
}

describe("utils/declarative/login", () => {
  beforeEach(() => {
    clearTokenCache();
  });

  it("validates login defaults", () => {
    expect(definition.auth).toMatchObject({
      type: "login",
      header: "Authorization",
      value: "Bearer {token}",
      ttl: 60,
      retryStatus: [401, 403],
    });
    expect(definition.auth.request.method).toBe("POST");
  });

  it("logs in once and caches the token", async () => {
    const send = loginOk();
    const first = await getToken(definition, base, options, send);
    const second = await getToken(definition, base, options, send);

    expect(first.token).toBe("tok-1");
    expect(second.token).toBe("tok-1");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("login", definition.auth.request);
  });

  it("shares one login between concurrent requests", async () => {
    const send = loginOk();
    const results = await Promise.all([1, 2, 3].map(() => getToken(definition, base, options, send)));

    expect(results.map((r) => r.token)).toEqual(["tok-1", "tok-1", "tok-1"]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("expires tokens after ttl and after invalidation", async () => {
    let time = 1_000;
    const now = () => time;
    const send = loginOk();
    const { key } = await getToken(definition, base, options, send, { now });

    time += 59_000;
    await getToken(definition, base, options, send, { now });
    expect(send).toHaveBeenCalledTimes(1);

    time += 2_000;
    await getToken(definition, base, options, send, { now });
    expect(send).toHaveBeenCalledTimes(2);

    invalidateToken(key);
    await getToken(definition, base, options, send, { now });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("uses separate cache entries per credentials, service url and definition", () => {
    const key = tokenCacheKey(definition, base, options);
    expect(tokenCacheKey(definition, base, { ...options, password: "other" })).not.toBe(key);
    expect(tokenCacheKey(definition, new URL("https://svc2.example/sub"), options)).not.toBe(key);
    expect(tokenCacheKey({ ...definition, id: "demo2" }, base, options)).not.toBe(key);
    expect(tokenCacheKey(definition, base, { ...options, unrelated: "x" })).toBe(key);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it("uses separate cache entries per login host and filled definition headers", () => {
    const withHost = (host) => ({
      ...definition,
      auth: { ...definition.auth, request: { ...definition.auth.request, host } },
    });
    expect(tokenCacheKey(withHost("https://a.example"), base, options)).not.toBe(
      tokenCacheKey(withHost("https://b.example"), base, options),
    );
    expect(tokenCacheKey(withHost("https://a.example"), base, options)).not.toBe(
      tokenCacheKey(definition, base, options),
    );

    const withHeader = (value) => ({ ...definition, headers: { "X-Login-Key": value } });
    const credA = { ...options, cred: "secret-a" };
    const credB = { ...options, cred: "secret-b" };
    expect(tokenCacheKey(withHeader("{cred}"), base, credA)).not.toBe(tokenCacheKey(withHeader("{cred}"), base, credB));
    expect(tokenCacheKey(withHeader("{cred}"), base, credA)).not.toBe(tokenCacheKey(definition, base, credA));
    expect(tokenCacheKey(withHeader("{cred}"), base, credA)).toBe(tokenCacheKey(withHeader("{cred}"), base, credA));
  });

  it("fails on login errors and missing tokens without the response body", async () => {
    const denied = vi.fn(async () => ({ status: 400, json: null }));
    await expect(getToken(definition, base, options, denied)).rejects.toMatchObject({
      message: "Login failed with HTTP 400",
      status: 400,
    });

    const empty = vi.fn(async () => ({ status: 200, json: { data: {} } }));
    await expect(getToken(definition, base, options, empty)).rejects.toMatchObject({ status: 502 });

    const broken = vi.fn(async () => {
      throw Object.assign(new Error("Request failed"), { status: 502 });
    });
    await expect(getToken(definition, base, options, broken)).rejects.toMatchObject({
      message: "Login request failed (network error, timeout or refused redirect)",
      status: 502,
    });

    // a missing widget option keeps its own message
    const missing = vi.fn(async () => {
      throw new TemplateError('missing widget option "password"');
    });
    await expect(getToken(definition, base, options, missing)).rejects.toThrow('missing widget option "password"');

    // a failed login is not cached
    const send = loginOk("tok-2");
    expect((await getToken(definition, base, options, send)).token).toBe("tok-2");
  });

  it("removes expired tokens when a new token is stored", async () => {
    const first = loginOk("tok-a");
    await getToken(definition, base, options, first, { now: () => 0 });
    await getToken(definition, base, { ...options, username: "other" }, loginOk("tok-b"), { now: () => 100_000 });

    // the first entry would still be valid at time 0 if it had not been dropped
    const again = loginOk("tok-a2");
    expect((await getToken(definition, base, options, again, { now: () => 0 })).token).toBe("tok-a2");
    expect(again).toHaveBeenCalledTimes(1);
  });

  it("builds the token header", () => {
    expect(loginHeaders(definition, options, "abc")).toEqual({ Authorization: "Bearer abc" });
    expect(() => loginHeaders(definition, options, "a\nb")).toThrow("line breaks");
  });

  it("detects rejected tokens by status or by an empty list in the configured request", () => {
    expect(needsRelogin(definition, "list", { status: 401 })).toBe(true);
    expect(needsRelogin(definition, "other", { status: 403 })).toBe(true);
    expect(needsRelogin(definition, "list", { status: 500 })).toBe(false);
    expect(needsRelogin(definition, "list", { status: 200, json: { items: [] } })).toBe(true);
    expect(needsRelogin(definition, "list", { status: 200, json: { items: [1] } })).toBe(false);
    expect(needsRelogin(definition, "other", { status: 200, json: { items: [] } })).toBe(false);
  });
});

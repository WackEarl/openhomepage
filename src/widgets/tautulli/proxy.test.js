import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { httpProxy, getServiceWidget } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
}));

vi.mock("utils/logger", () => ({
  default: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("utils/config/service-helpers", () => ({
  default: getServiceWidget,
}));
vi.mock("utils/proxy/http", () => ({
  httpProxy,
}));

import widget from "./widget";

const tautulliProxyHandler = widget.proxyHandler;

describe("widgets/tautulli/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServiceWidget.mockResolvedValue({ type: "tautulli", url: "http://tautulli", key: "secret-key" });
    httpProxy.mockResolvedValue([200, "application/json", Buffer.from(JSON.stringify({ response: { data: {} } }))]);
  });

  it("sends the API key in the X-Api-Key header and not in the query string", async () => {
    const req = { query: { group: "g", service: "svc", endpoint: "get_activity", index: "0" } };
    const res = createMockRes();

    await tautulliProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(1);
    const [rawUrl, params] = httpProxy.mock.calls[0];
    const url = rawUrl.toString();
    expect(url).toBe("http://tautulli/api/v2?cmd=get_activity");
    expect(url).not.toContain("apikey");
    expect(params.headers["X-Api-Key"]).toBe("secret-key");
    expect(res.statusCode).toBe(200);
  });

  it("keeps custom widget headers next to the API key header", async () => {
    getServiceWidget.mockResolvedValue({
      type: "tautulli",
      url: "http://tautulli",
      key: "secret-key",
      headers: { "X-Custom": "1" },
    });
    const req = { query: { group: "g", service: "svc", endpoint: "get_activity", index: "0" } };
    const res = createMockRes();

    await tautulliProxyHandler(req, res);

    const [, params] = httpProxy.mock.calls[0];
    expect(params.headers["X-Custom"]).toBe("1");
    expect(params.headers["X-Api-Key"]).toBe("secret-key");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { httpProxy, getServiceWidget, cache, logger } = vi.hoisted(() => {
  const store = new Map();

  return {
    httpProxy: vi.fn(),
    getServiceWidget: vi.fn(),
    cache: {
      get: vi.fn((k) => store.get(k)),
      put: vi.fn((k, v) => store.set(k, v)),
      del: vi.fn((k) => store.delete(k)),
      _reset: () => store.clear(),
    },
    logger: {
      debug: vi.fn(),
      error: vi.fn(),
    },
  };
});

vi.mock("utils/logger", () => ({
  default: () => logger,
}));
vi.mock("utils/config/service-helpers", () => ({
  default: getServiceWidget,
}));
vi.mock("utils/proxy/http", () => ({
  httpProxy,
}));
vi.mock("memory-cache", () => ({
  default: cache,
  ...cache,
}));

import homeboxProxyHandler from "./proxy";

describe("widgets/homebox/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cache._reset();
  });

  it("logs in and returns group statistics + currency", async () => {
    getServiceWidget.mockResolvedValue({
      url: "http://homebox",
      username: "u",
      password: "p",
    });

    httpProxy
      .mockResolvedValueOnce([
        200,
        "application/json",
        Buffer.from(JSON.stringify({ token: "tok", expiresAt: new Date(Date.now() + 60_000).toISOString() })),
      ])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ totalItems: 1, totalUsers: 2 }))])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ currency: "USD" }))]);

    const req = { query: { group: "g", service: "svc", index: "0" } };
    const res = createMockRes();

    await homeboxProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(3);
    expect(httpProxy.mock.calls[0][0]).toBe("http://homebox/api/v1/users/login");
    expect(res.statusCode).toBe(200);
    expect(res.body.currencyCode).toBe("USD");
    expect(res.body.users).toBe(2);
  });

  async function runWithStats(stats) {
    getServiceWidget.mockResolvedValue({ url: "http://homebox", username: "u", password: "p" });
    httpProxy
      .mockResolvedValueOnce([
        200,
        "application/json",
        Buffer.from(JSON.stringify({ token: "tok", expiresAt: new Date(Date.now() + 60_000).toISOString() })),
      ])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify(stats))])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ currency: "USD" }))]);
    const res = createMockRes();
    await homeboxProxyHandler({ query: { group: "g", service: "svc", index: "0" } }, res);
    return res;
  }

  it("reads the tag count from totalTags (Homebox >= v0.23.0)", async () => {
    const res = await runWithStats({ totalItems: 1, totalTags: 7 });
    expect(res.body.labels).toBe(7);
  });

  it("falls back to totalLabels for older Homebox versions", async () => {
    const res = await runWithStats({ totalItems: 1, totalLabels: 5 });
    expect(res.body.labels).toBe(5);
  });

  it("prefers totalTags when both names are present", async () => {
    const res = await runWithStats({ totalTags: 7, totalLabels: 5 });
    expect(res.body.labels).toBe(7);
  });

  it("uses a static API key as Bearer token and skips the form login", async () => {
    getServiceWidget.mockResolvedValue({ url: "http://homebox", key: "hb_secret" });
    httpProxy
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ totalItems: 1, totalTags: 3 }))])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ currency: "EUR" }))]);
    const res = createMockRes();
    await homeboxProxyHandler({ query: { group: "g", service: "svc", index: "0" } }, res);

    expect(httpProxy).toHaveBeenCalledTimes(2);
    expect(httpProxy.mock.calls.map((call) => call[0].toString())).toEqual([
      "http://homebox/api/v1/groups/statistics",
      "http://homebox/api/v1/groups",
    ]);
    httpProxy.mock.calls.forEach((call) => expect(call[1].headers.Authorization).toBe("Bearer hb_secret"));
    expect(res.body.labels).toBe(3);
    expect(res.body.currencyCode).toBe("EUR");
  });

  it("does not fall back to the form login when the API key is rejected", async () => {
    getServiceWidget.mockResolvedValue({ url: "http://homebox", key: "hb_bad" });
    httpProxy.mockResolvedValue([401, "application/json", Buffer.from("{}")]);
    const res = createMockRes();
    await homeboxProxyHandler({ query: { group: "g", service: "svc", index: "0" } }, res);

    expect(httpProxy.mock.calls.some((call) => call[0].toString().includes("/users/login"))).toBe(false);
  });
});

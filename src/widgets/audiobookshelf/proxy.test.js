import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { httpProxy, getServiceWidget, logger } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
  logger: { debug: vi.fn(), error: vi.fn() },
}));

vi.mock("utils/logger", () => ({
  default: () => logger,
}));
vi.mock("utils/config/service-helpers", () => ({
  default: getServiceWidget,
}));
vi.mock("utils/proxy/http", () => ({
  httpProxy,
}));
vi.mock("widgets/widgets", () => ({
  default: {
    audiobookshelf: {
      api: "{url}/api/{endpoint}",
    },
  },
}));

import audiobookshelfProxyHandler from "./proxy";

describe("widgets/audiobookshelf/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retrieves libraries and per-library stats", async () => {
    getServiceWidget.mockResolvedValue({ type: "audiobookshelf", url: "http://abs", key: "k" });

    httpProxy
      .mockResolvedValueOnce([
        200,
        "application/json",
        Buffer.from(
          JSON.stringify({
            libraries: [
              { id: "l1", name: "A" },
              { id: "l2", name: "B" },
            ],
          }),
        ),
      ])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ total: 1 }))])
      .mockResolvedValueOnce([200, "application/json", Buffer.from(JSON.stringify({ total: 2 }))]);

    const req = { query: { group: "g", service: "svc", endpoint: "libraries", index: "0" } };
    const res = createMockRes();

    await audiobookshelfProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(3);
    expect(httpProxy.mock.calls[0][1].headers.Authorization).toBe("Bearer k");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual([
      { id: "l1", name: "A", stats: { total: 1 } },
      { id: "l2", name: "B", stats: { total: 2 } },
    ]);
  });

  it("uses the inline stats from /api/libraries?include=stats and sends no per-library requests", async () => {
    getServiceWidget.mockResolvedValue({ type: "audiobookshelf", url: "http://abs", key: "k" });

    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      Buffer.from(
        JSON.stringify({
          libraries: [
            { id: "l1", name: "A", mediaType: "book", stats: { totalItems: 3, totalDuration: 100 } },
            { id: "l2", name: "B", mediaType: "podcast", stats: { totalItems: 4, totalDuration: 200 } },
          ],
        }),
      ),
    ]);

    const req = { query: { group: "g", service: "svc", endpoint: "libraries", index: "0" } };
    const res = createMockRes();

    await audiobookshelfProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(1);
    expect(httpProxy.mock.calls[0][0].toString()).toBe("http://abs/api/libraries?include=stats");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual([
      { id: "l1", name: "A", mediaType: "book", stats: { totalItems: 3, totalDuration: 100 } },
      { id: "l2", name: "B", mediaType: "podcast", stats: { totalItems: 4, totalDuration: 200 } },
    ]);
  });

  it("falls back to per-library stats when include=stats returns an empty stats object", async () => {
    getServiceWidget.mockResolvedValue({ type: "audiobookshelf", url: "http://abs", key: "k" });

    httpProxy
      .mockResolvedValueOnce([
        200,
        "application/json",
        Buffer.from(
          JSON.stringify({
            libraries: [
              { id: "l1", name: "A", mediaType: "book", stats: {} },
              { id: "l2", name: "B", mediaType: "podcast", stats: {} },
            ],
          }),
        ),
      ])
      .mockResolvedValueOnce([
        200,
        "application/json",
        Buffer.from(JSON.stringify({ totalItems: 3, totalDuration: 100 })),
      ])
      .mockResolvedValueOnce([
        200,
        "application/json",
        Buffer.from(JSON.stringify({ totalItems: 4, totalDuration: 200 })),
      ]);

    const req = { query: { group: "g", service: "svc", endpoint: "libraries", index: "0" } };
    const res = createMockRes();

    await audiobookshelfProxyHandler(req, res);

    expect(httpProxy).toHaveBeenCalledTimes(3);
    expect(httpProxy.mock.calls[0][0].toString()).toBe("http://abs/api/libraries?include=stats");
    expect(httpProxy.mock.calls[1][0].toString()).toBe("http://abs/api/libraries/l1/stats");
    expect(httpProxy.mock.calls[2][0].toString()).toBe("http://abs/api/libraries/l2/stats");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual([
      { id: "l1", name: "A", mediaType: "book", stats: { totalItems: 3, totalDuration: 100 } },
      { id: "l2", name: "B", mediaType: "podcast", stats: { totalItems: 4, totalDuration: 200 } },
    ]);
  });
});

import http from "node:http";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Uses the real httpProxy against local servers to prove that redirects are not followed and that
// credentials never reach another host.

vi.mock("utils/logger", () => ({ default: () => ({ debug: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }));
vi.mock("utils/config/service-helpers", () => ({ default: vi.fn() }));

import { validateDefinition } from "./definition";
import { evaluateDefinition } from "./handler";

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

describe("declarative widgets with the real httpProxy", () => {
  let service;
  let other;
  const otherRequests = [];

  beforeAll(async () => {
    other = await listen((req, res) => {
      otherRequests.push(req.headers);
      res.setHeader("Content-Type", "application/json");
      res.end('{"leaked":true}');
    });
    const otherUrl = `http://127.0.0.1:${other.address().port}/steal`;
    service = await listen((req, res) => {
      if (req.url.startsWith("/redirect")) {
        res.statusCode = 302;
        res.setHeader("Location", otherUrl);
        res.end();
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ auth: req.headers.authorization ?? null, path: req.url }));
    });
  });

  afterAll(() => {
    service.close();
    other.close();
  });

  function definitionFor(requestPath) {
    return validateDefinition(
      {
        schemaVersion: 1,
        id: "local",
        auth: { type: "bearer" },
        requests: { main: { path: requestPath } },
        fields: { auth: { path: "$.auth" }, path: { path: "$.path" } },
      },
      "local",
    );
  }

  it("fetches and evaluates a response", async () => {
    const url = `http://127.0.0.1:${service.address().port}`;
    const { values } = await evaluateDefinition(definitionFor("/ok/{id}"), { url, key: "k1", id: "x y" });
    expect(values).toEqual({ auth: "Bearer k1", path: "/ok/x%20y" });
  });

  it("does not follow redirects, so credentials never reach another host", async () => {
    const url = `http://127.0.0.1:${service.address().port}`;
    // httpProxy resolves a refused redirect (maxRedirects: 0) as HTTP 500 without response headers,
    // which is reported as a gateway error instead of an HTTP 500 of the service.
    await expect(evaluateDefinition(definitionFor("/redirect"), { url, key: "k1" })).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining("refused redirect"),
    });
    expect(otherRequests).toHaveLength(0);
  });
});

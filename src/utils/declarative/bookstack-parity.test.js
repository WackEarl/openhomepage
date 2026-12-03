import { readFileSync } from "fs";
import path from "path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

// The declarative example must behave like the built-in BookStack code widget before the code widget is removed.

const { httpProxy, getServiceWidget } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
}));

vi.mock("utils/logger", () => ({ default: () => ({ debug: vi.fn(), error: vi.fn() }) }));
vi.mock("utils/config/service-helpers", () => ({ default: getServiceWidget }));
vi.mock("utils/proxy/http", () => ({ httpProxy }));
vi.mock("widgets/widgets", () => ({ default: { bookstack: { api: "{url}/{endpoint}" } } }));

import { validateDefinition } from "./definition";
import { evaluateDefinition } from "./handler";

import { loadYaml } from "utils/config/yaml";
import bookstackProxyHandler from "widgets/bookstack/proxy";

const EXAMPLE = path.join(process.cwd(), "docs/widgets/declarative/bookstack.yaml");
const definition = validateDefinition(loadYaml(readFileSync(EXAMPLE, "utf8")), "bookstack");

const WIDGET = {
  type: "bookstack",
  url: "http://bookstack.example/",
  tokenId: "id-1",
  tokenSecret: "secret-1",
};

const TOTALS = { shelves: 2, books: 5, chapters: 9, pages: 21 };

function requestKey(url, params) {
  const parsed = new URL(url);
  return `${params.method} ${parsed.origin}${parsed.pathname}?${parsed.searchParams} ${params.headers.Authorization}`;
}

describe("declarative BookStack example (parity with widgets/bookstack)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getServiceWidget.mockResolvedValue(WIDGET);
    httpProxy.mockImplementation(async (url) => {
      const resource = new URL(url).pathname.split("/api/")[1];
      return [200, "application/json", Buffer.from(JSON.stringify({ data: [{}], total: TOTALS[resource] }))];
    });
  });

  it("returns the same values for the same responses", async () => {
    const res = createMockRes();
    await bookstackProxyHandler({ query: { group: "g", service: "s", index: "0" } }, res);
    const codeValues = res.body;

    const { values } = await evaluateDefinition(definition, WIDGET);

    expect(codeValues).toEqual(TOTALS);
    expect(values).toEqual(codeValues);
  });

  it("sends the same requests with the same Token auth", async () => {
    await bookstackProxyHandler({ query: { group: "g", service: "s", index: "0" } }, createMockRes());
    const codeRequests = httpProxy.mock.calls.map(([url, params]) => requestKey(url, params)).sort();

    httpProxy.mockClear();
    await evaluateDefinition(definition, WIDGET);
    const declarativeRequests = httpProxy.mock.calls.map(([url, params]) => requestKey(url, params)).sort();

    expect(declarativeRequests).toEqual(codeRequests);
    expect(declarativeRequests).toHaveLength(4);
    expect(declarativeRequests[0]).toContain("Token id-1:secret-1");
    httpProxy.mock.calls.forEach(([, params]) => {
      expect(params.headers.Accept).toBe("application/json");
      expect(params.maxRedirects).toBe(0);
    });
  });

  it("uses the same field ids and translation keys as the code widget", () => {
    expect(Object.keys(definition.fields)).toEqual(["shelves", "books", "chapters", "pages"]);
    Object.entries(definition.fields).forEach(([id, field]) => {
      expect(field.label).toBe(`bookstack.${id}`);
      expect(field.format).toBeUndefined();
    });
    expect(definition.defaultFields).toEqual(["shelves", "books", "chapters", "pages"]);
  });

  it("fails like the code widget when the API rejects the token", async () => {
    httpProxy.mockResolvedValue([403, "application/json", Buffer.from('{"error":"denied"}')]);

    const res = createMockRes();
    await bookstackProxyHandler({ query: { group: "g", service: "s", index: "0" } }, res);
    expect(res.statusCode).toBe(403);

    await expect(evaluateDefinition(definition, WIDGET)).rejects.toMatchObject({ status: 403 });
  });
});

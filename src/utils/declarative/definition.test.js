import { mkdirSync, rmSync, writeFileSync } from "fs";
import path from "path";

import { afterAll, describe, expect, it, vi } from "vitest";

const { confDir } = vi.hoisted(() => ({
  confDir: `${process.env.TMPDIR ?? "/tmp"}/homepage-declarative-definition-${process.pid}`,
}));

vi.mock("utils/config/config", () => ({ CONF_DIR: confDir }));

import {
  DefinitionError,
  definitionFile,
  hasDefinition,
  loadDefinition,
  publicSpec,
  validateDefinition,
} from "./definition";

const minimal = {
  schemaVersion: 1,
  id: "demo",
  requests: { stats: { path: "/api/stats" } },
  fields: { total: { path: "$.total" } },
};

function withChanges(changes) {
  return { ...minimal, ...changes };
}

describe("utils/declarative/definition", () => {
  mkdirSync(path.join(confDir, "widgets"), { recursive: true });

  afterAll(() => {
    rmSync(confDir, { recursive: true, force: true });
  });

  it("validates a minimal definition and fills defaults", () => {
    const definition = validateDefinition(minimal, "demo");
    expect(definition.auth).toEqual({ type: "none" });
    expect(definition.headers).toEqual({});
    expect(definition.requests.stats.method).toBe("GET");
    expect(definition.fields.total.source).toBe("stats");
    expect(definition.defaultFields).toEqual(["total"]);
    expect(definition.refreshInterval).toBe(10000);
  });

  it.each([
    [{ schemaVersion: 2 }, "schemaVersion must be 1"],
    [{ id: "other" }, "must match the file name"],
    [{ extra: true }, 'unknown key "extra"'],
    [{ requests: {} }, "at least one request"],
    [{ requests: { stats: { path: "api/stats" } } }, 'start with a single "/"'],
    [{ requests: { stats: { path: "//evil.example/x" } } }, 'start with a single "/"'],
    [{ requests: { stats: { path: "/\\evil.example" } } }, 'start with a single "/"'],
    [{ requests: { stats: { path: "/@evil.example" } } }, 'must not contain "@"'],
    [{ requests: { stats: { path: "/x?a=1" } } }, 'must not contain "@", "?" or "#"'],
    [{ requests: { stats: { path: "/x", method: "DELETE" } } }, "GET or POST"],
    [{ requests: { stats: { path: "/x", body: {} } } }, "needs method POST"],
    [{ requests: { stats: { path: "/x", query: { a: { b: 1 } } } } }, "string, number or boolean"],
    [{ requests: { stats: { path: "/{url}/x" } } }, '"{url}" must not be used'],
    [{ fields: {} }, "at least one field"],
    [{ fields: { total: { path: "$.__proto__" } } }, "not allowed"],
    [{ fields: { total: { color: "red" } } }, 'unknown key "color"'],
    [
      { requests: { a: { path: "/a" }, b: { path: "/b" } }, fields: { total: { path: "$" } } },
      "source must name one of the requests",
    ],
    [{ auth: { type: "cookie" } }, "auth.type must be one of"],
    [{ auth: { type: "header", name: "Bad Header", value: "x" } }, "not a valid header name"],
    [{ auth: { type: "bearer", name: "x" } }, 'unknown key "name" in auth'],
    [{ headers: { "X-A": "{url}" } }, '"{url}" must not be used'],
    [{ auth: { type: "login" } }, "auth.request is required"],
    [{ auth: { type: "login", request: { path: "login" } } }, 'start with a single "/"'],
    [{ auth: { type: "login", request: { path: "/l" }, value: "Bearer x" } }, 'must contain "{token}"'],
    [{ auth: { type: "login", request: { path: "/l" }, token: "token" } }, "auth.token"],
    [{ auth: { type: "login", request: { path: "/l" }, ttl: 0 } }, "auth.ttl"],
    [{ auth: { type: "login", request: { path: "/l" }, retryStatus: [500] } }, "4xx status codes"],
    [{ auth: { type: "login", request: { path: "/l" }, header: "Bad Header" } }, "not a valid header name"],
    [{ auth: { type: "login", request: { path: "/{url}" } } }, '"{url}" must not be used'],
    [{ auth: { type: "login", request: { path: "/l" }, retryIfEmpty: "$.items" } }, "source and path"],
    [
      { auth: { type: "login", request: { path: "/l" }, retryIfEmpty: { source: "nope", path: "$.items" } } },
      "retryIfEmpty.source must name one of the requests",
    ],
    [{ defaultFields: ["nope"] }, "defaultFields must list field ids"],
    [{ refreshInterval: 10 }, "refreshInterval must be an integer"],
  ])("rejects invalid definitions %#", (changes, message) => {
    expect(() => validateDefinition(withChanges(changes), "demo")).toThrow(DefinitionError);
    expect(() => validateDefinition(withChanges(changes), "demo")).toThrow(message);
  });

  it("rejects too many requests", () => {
    const requests = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`r${i}`, { path: "/x" }]));
    expect(() => validateDefinition(withChanges({ requests, fields: { a: { source: "r0" } } }), "demo")).toThrow(
      "not define more than 8",
    );
  });

  it("only accepts safe type names as file names", () => {
    expect(definitionFile("demo")).toBe(path.join(confDir, "widgets", "demo.yaml"));
    expect(definitionFile("../settings")).toBeNull();
    expect(definitionFile("Demo")).toBeNull();
    expect(definitionFile(undefined)).toBeNull();
    expect(hasDefinition("../settings")).toBe(false);
  });

  it("loads definitions from CONF_DIR/widgets on every call", () => {
    const file = path.join(confDir, "widgets", "demo.yaml");
    writeFileSync(file, "schemaVersion: 1\nid: demo\nrequests:\n  stats: { path: /api/stats }\nfields:\n  total: {}\n");
    expect(hasDefinition("demo")).toBe(true);
    expect(loadDefinition("demo").fields.total.path).toBe("$");

    writeFileSync(file, "schemaVersion: 1\nid: demo\nrequests:\n  stats: { path: /v2 }\nfields:\n  total: {}\n");
    expect(loadDefinition("demo").requests.stats.path).toBe("/v2");
  });

  it("reports missing or broken files without leaking server paths", () => {
    expect(hasDefinition("absent")).toBe(false);
    expect(() => loadDefinition("absent")).toThrow("cannot read widgets/absent.yaml: ENOENT");
    try {
      loadDefinition("absent");
    } catch (error) {
      expect(error.message).not.toContain(confDir);
    }

    writeFileSync(path.join(confDir, "widgets", "broken.yaml"), "a: [");
    expect(() => loadDefinition("broken")).toThrow(DefinitionError);

    mkdirSync(path.join(confDir, "widgets", "folder.yaml"));
    expect(hasDefinition("folder")).toBe(false);
  });

  it("exposes only labels and formats in the public spec", () => {
    const definition = validateDefinition(
      withChanges({
        auth: { type: "bearer", token: "{key}" },
        headers: { "X-Secret": "{key}" },
        fields: { total: { label: "Total", path: "$.total", format: "number", suffix: "x", scale: 2 } },
      }),
      "demo",
    );
    const spec = publicSpec(definition);
    expect(spec).toEqual({
      defaultFields: ["total"],
      refreshInterval: 10000,
      fields: { total: { label: "Total", format: "number", suffix: "x", scale: 2 } },
    });
    expect(JSON.stringify(spec)).not.toMatch(/key|api\/stats|bearer|X-Secret/);
  });
});

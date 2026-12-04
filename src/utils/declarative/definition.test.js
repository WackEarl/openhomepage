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

  describe("options, conditions and expressions", () => {
    it("validates declared options", () => {
      const definition = validateDefinition(
        withChanges({ options: { version: { default: 2, values: [1, 2] }, mode: {} } }),
        "demo",
      );
      expect(definition.options).toEqual({ version: { default: 2, values: [1, 2] }, mode: {} });
      expect(validateDefinition(minimal, "demo").options).toEqual({});

      expect(() => validateDefinition(withChanges({ options: [] }), "demo")).toThrow("options must be an object");
      expect(() => validateDefinition(withChanges({ options: { url: {} } }), "demo")).toThrow(
        "not a valid option name",
      );
      expect(() => validateDefinition(withChanges({ options: { "a b": {} } }), "demo")).toThrow(
        "not a valid option name",
      );
      expect(() => validateDefinition(withChanges({ options: { v: { other: 1 } } }), "demo")).toThrow(
        'unknown key "other"',
      );
      expect(() => validateDefinition(withChanges({ options: { v: { default: {} } } }), "demo")).toThrow("scalar");
      expect(() => validateDefinition(withChanges({ options: { v: { values: [] } } }), "demo")).toThrow(
        "list of scalars",
      );
      expect(() => validateDefinition(withChanges({ options: { v: { default: 3, values: [1, 2] } } }), "demo")).toThrow(
        "one of its values",
      );
    });

    it("validates conditions on requests", () => {
      const definition = validateDefinition(
        withChanges({ requests: { stats: { path: "/api/stats", when: { version: 2, key: true } } } }),
        "demo",
      );
      expect(definition.requests.stats.when).toEqual({ version: 2, key: true });
      expect(() => validateDefinition(withChanges({ requests: { stats: { path: "/a", when: [] } } }), "demo")).toThrow(
        "object of option conditions",
      );
      expect(() => validateDefinition(withChanges({ requests: { stats: { path: "/a", when: {} } } }), "demo")).toThrow(
        "object of option conditions",
      );
      expect(() =>
        validateDefinition(withChanges({ requests: { stats: { path: "/a", when: { "a-b": 1 } } } }), "demo"),
      ).toThrow("not a valid option name");
      expect(() =>
        validateDefinition(withChanges({ requests: { stats: { path: "/a", when: { a: {} } } } }), "demo"),
      ).toThrow("string, number, true or false");
    });

    it("accepts a list of auth blocks with conditions", () => {
      const definition = validateDefinition(
        withChanges({
          auth: [
            { when: { key: true }, type: "bearer", token: "{key}" },
            { when: { username: true }, type: "basic" },
            { type: "none" },
          ],
        }),
        "demo",
      );
      expect(definition.auth.map((block) => block.type)).toEqual(["bearer", "basic", "none"]);
      expect(definition.auth[0].when).toEqual({ key: true });
      expect(() => validateDefinition(withChanges({ auth: [] }), "demo")).toThrow("empty list");
      expect(() => validateDefinition(withChanges({ auth: [{ type: "header" }] }), "demo")).toThrow("auth[0].name");
      expect(() => validateDefinition(withChanges({ auth: [{ type: "nope" }] }), "demo")).toThrow("auth[0].type");
    });

    it("does not allow conditions on the login request itself", () => {
      expect(() =>
        validateDefinition(
          withChanges({ auth: { type: "login", request: { path: "/login", when: { a: 1 } } } }),
          "demo",
        ),
      ).toThrow('auth.request must not have "when"');
    });

    it("picks other default fields for matching options", () => {
      const definition = validateDefinition(
        withChanges({
          fields: { total: { path: "$.total" }, failed: { path: "$.failed" }, time: { path: "$.time" } },
          defaultFields: ["total", "time"],
          defaultFieldsWhen: [{ when: { version: 2 }, fields: ["total", "failed"] }],
        }),
        "demo",
      );
      expect(publicSpec(definition, {}).defaultFields).toEqual(["total", "time"]);
      expect(publicSpec(definition, { version: 1 }).defaultFields).toEqual(["total", "time"]);
      expect(publicSpec(definition, { version: "2" }).defaultFields).toEqual(["total", "failed"]);
      expect(publicSpec(validateDefinition(minimal, "demo"), { version: 2 }).defaultFields).toEqual(["total"]);

      const bad = (defaultFieldsWhen) => () => validateDefinition(withChanges({ defaultFieldsWhen }), "demo");
      expect(bad({})).toThrow("must be a list");
      expect(bad([1])).toThrow("must be an object");
      expect(bad([{ fields: ["total"] }])).toThrow("option conditions");
      expect(bad([{ when: { a: 1 }, fields: ["nope"] }])).toThrow("must list field ids");
      expect(bad([{ when: { a: 1 }, fields: ["total"], other: 1 }])).toThrow('unknown key "other"');
    });

    it("takes decimals from a number or from an option", () => {
      const definition = validateDefinition(
        withChanges({
          options: { precision: { default: 0 } },
          fields: {
            fixed: { path: "$.a", format: "bitrate", decimals: 2 },
            chosen: { path: "$.b", format: "bitrate", decimals: "{precision}" },
            digits: { path: "$.c", format: "percent", maximumFractionDigits: "{precision}" },
          },
        }),
        "demo",
      );
      const decimals = (options) => publicSpec(definition, options).fields.chosen.decimals;
      expect(publicSpec(definition, {}).fields.fixed.decimals).toBe(2);
      expect(decimals({ precision: 3 })).toBe(3);
      expect(decimals({ precision: "4" })).toBe(4);
      expect(decimals({})).toBe(0);
      expect(decimals({ precision: -1 })).toBe(0);
      expect(decimals({ precision: 1.5 })).toBe(0);
      expect(decimals({ precision: 99 })).toBe(0);
      expect(publicSpec(definition, { precision: 1 }).fields.digits.maximumFractionDigits).toBe(1);

      const bad = (field) => () =>
        validateDefinition(withChanges({ fields: { total: { path: "$.total", ...field } } }), "demo");
      expect(bad({ decimals: -1 })).toThrow("whole number from 0 to 20");
      expect(bad({ decimals: "two" })).toThrow("whole number from 0 to 20");
      expect(bad({ decimals: "{missing}" })).toThrow('"missing" is not a declared option');
    });

    it("validates showIf like a value expression", () => {
      const field = (showIf) => () =>
        validateDefinition(withChanges({ fields: { total: { path: "$.total", showIf } } }), "demo");
      expect(field("$.total > 1")).not.toThrow();
      expect(field("$stats.total > 1")).not.toThrow();
      expect(field("$other.total > 1")).toThrow('"$other" is not a request name');
      expect(field("1 +")).toThrow("showIf");
      const twoRequests = {
        requests: { a: { path: "/a" }, b: { path: "/b" } },
        fields: { total: { value: "$a.x", showIf: "$.x" } },
      };
      expect(() => validateDefinition(withChanges(twoRequests), "demo")).toThrow('"$" needs "source"');
    });

    it("accepts translateRemap only as a boolean", () => {
      const field = (translateRemap) => () =>
        validateDefinition(withChanges({ fields: { total: { path: "$.total", translateRemap } } }), "demo");
      expect(field(true)).not.toThrow();
      expect(field("yes")).toThrow("translateRemap must be true or false");
    });

    it("validates a field expression and its sources", () => {
      const definition = validateDefinition(
        withChanges({
          requests: { stats: { path: "/api/stats" }, other: { path: "/api/other" } },
          fields: {
            up: { source: "stats", value: 'count($.items, @.status == "up")' },
            ratio: { value: "$stats.used / $other.total * 100", format: "percent" },
          },
        }),
        "demo",
      );
      expect(definition.fields.up.source).toBe("stats");
      expect(definition.fields.up.expression.ast.type).toBe("call");
      expect(definition.fields.ratio.source).toBeUndefined();
      // the compiled expression never reaches the browser
      expect(JSON.stringify(publicSpec(definition))).not.toContain("expression");
      expect(publicSpec(definition).fields.ratio).toEqual({ format: "percent" });
    });

    it("uses the only request as the default source of an expression", () => {
      const definition = validateDefinition(withChanges({ fields: { n: { value: "count($.items)" } } }), "demo");
      expect(definition.fields.n.source).toBe("stats");
    });

    it("rejects bad expressions", () => {
      const two = { stats: { path: "/api/stats" }, other: { path: "/api/other" } };
      expect(() => validateDefinition(withChanges({ fields: { n: { value: "1 +" } } }), "demo")).toThrow(
        "fields.n.value",
      );
      expect(() => validateDefinition(withChanges({ fields: { n: { value: "foo(1)" } } }), "demo")).toThrow(
        "unknown function",
      );
      expect(() => validateDefinition(withChanges({ fields: { n: { path: "$.a", value: "1" } } }), "demo")).toThrow(
        'either "path" or "value"',
      );
      expect(() => validateDefinition(withChanges({ fields: { n: { value: "$nope.a" } } }), "demo")).toThrow(
        '"$nope" is not a request name',
      );
      expect(() => validateDefinition(withChanges({ requests: two, fields: { n: { value: "$.a" } } }), "demo")).toThrow(
        'needs "source"',
      );
      expect(() =>
        validateDefinition(withChanges({ requests: two, fields: { n: { source: "x", value: "1" } } }), "demo"),
      ).toThrow("must name one of the requests");
      // constants and named sources need no default source
      expect(
        validateDefinition(withChanges({ requests: two, fields: { n: { value: "1 + $stats.a" } } }), "demo"),
      ).toBeTruthy();
    });

    it("rejects dot segments in paths and {url} in bodies", () => {
      ["/api/../x", "/api/./x", "/..", "/api/%2e%2E/x", "/api/%2e/x"].forEach((requestPath) => {
        expect(() => validateDefinition(withChanges({ requests: { stats: { path: requestPath } } }), "demo")).toThrow(
          "segments",
        );
      });
      expect(
        validateDefinition(withChanges({ requests: { stats: { path: "/api/v1.2/a..b/.hidden" } } }), "demo"),
      ).toBeTruthy();

      expect(() =>
        validateDefinition(
          withChanges({ requests: { stats: { path: "/a", method: "POST", body: { nested: ["{url}"] } } } }),
          "demo",
        ),
      ).toThrow('"{url}" must not be used');
      expect(() =>
        validateDefinition(
          withChanges({ auth: { type: "login", request: { path: "/login", body: { target: "{url}" } } } }),
          "demo",
        ),
      ).toThrow('"{url}" must not be used');
      expect(() =>
        validateDefinition(
          withChanges({ auth: [{ type: "header", name: "X-A", value: "{url}" }, { type: "none" }] }),
          "demo",
        ),
      ).toThrow('"{url}" must not be used');
    });
    describe("fixed hosts", () => {
      it("accepts a request host that is listed in allowedHosts", () => {
        const definition = validateDefinition(
          withChanges({
            allowedHosts: ["https://api.example.com"],
            requests: { stats: { host: "https://api.example.com", path: "/v1/stats" } },
          }),
          "demo",
        );
        expect(definition.allowedHosts).toEqual(["https://api.example.com"]);
        expect(definition.requests.stats.host).toBe("https://api.example.com");
      });

      it("rejects a request host that is not listed, and hosts that are not fixed https origins", () => {
        expect(() =>
          validateDefinition(
            withChanges({ requests: { stats: { host: "https://api.example.com", path: "/v1" } } }),
            "demo",
          ),
        ).toThrow("must be listed in allowedHosts");
        [
          "http://api.example.com",
          "https://api.example.com/path",
          "https://user:pass@api.example.com",
          "https://api.example.com?x=1",
        ].forEach((host) => {
          expect(() => validateDefinition(withChanges({ allowedHosts: [host] }), "demo")).toThrow("https origin");
        });
        expect(() => validateDefinition(withChanges({ allowedHosts: ["https://{host}"] }), "demo")).toThrow(
          "must not contain placeholders",
        );
        expect(() => validateDefinition(withChanges({ allowedHosts: [] }), "demo")).toThrow("non-empty list");
      });

      it("accepts a list of query values for repeated query parameters", () => {
        const definition = validateDefinition(
          withChanges({ requests: { stats: { path: "/api/stats", query: { actions: ["a", "b"], limit: 5 } } } }),
          "demo",
        );
        expect(definition.requests.stats.query.actions).toEqual(["a", "b"]);
        expect(() =>
          validateDefinition(withChanges({ requests: { stats: { path: "/api/stats", query: { a: [] } } } }), "demo"),
        ).toThrow("or a list of them");
      });
    });
  });
});

import { describe, expect, it } from "vitest";

import { ExpressionError, evaluateExpression, parseExpression } from "./expression";

const SOURCES = {
  main: {
    total: 10,
    used: 4,
    zero: 0,
    name: "nas",
    text: "12",
    nothing: null,
    items: [
      { name: "a", status: "up", size: 5, enabled: true, tags: { x: 1 } },
      { name: "b", status: "down", size: 7, enabled: false },
      { name: "c", status: "up", size: "3", enabled: true },
      { name: "d", status: "up" },
    ],
    map: { one: 1, two: 2, three: 3 },
    "x-total": 8,
  },
  other: { value: 3, list: [{ n: 1 }, { n: 2 }] },
};

function run(expression, sources = SOURCES, options = { email: "Me@Example.com", count: 3, empty: "" }) {
  return evaluateExpression(parseExpression(expression), { sources, defaultSource: "main", options });
}

describe("declarative/expression", () => {
  describe("arithmetic", () => {
    it.each([
      ["$.total + $.used", 14],
      ["$.total - $.used", 6],
      ["$.total * $.used", 40],
      ["$.total / $.used", 2.5],
      ["$.total % 4", 2],
      ["$.used / $.total * 100", 40],
      ["(1 + 2) * 3", 9],
      ["1 + 2 * 3", 7],
      ["-$.used", -4],
      ["2 - -1", 3],
      ["$.text * 2", 24],
      [".5 + 1", 1.5],
      ["$.total/$.used", 2.5],
      ["$.total-1", 9],
    ])("%s = %s", (expression, expected) => {
      expect(run(expression)).toBe(expected);
    });

    it("gives null for missing values, division by zero and non-numbers", () => {
      expect(run("$.missing + 1")).toBeNull();
      expect(run("$.nothing * 2")).toBeNull();
      expect(run("$.total / $.zero")).toBeNull();
      expect(run("$.total % $.zero")).toBeNull();
      expect(run("$.name * 2")).toBeNull();
      expect(run("$.items * 2")).toBeNull();
    });

    it("joins strings with + and keeps null contagious", () => {
      expect(run('$.used + " / " + $.total')).toBe("4 / 10");
      expect(run('"v" + $.name')).toBe("vnas");
      expect(run('$.used + " / " + $.missing')).toBeNull();
    });
  });

  describe("paths", () => {
    it("reads the default source, named sources, quoted keys and array indexes", () => {
      expect(run("$.name")).toBe("nas");
      expect(run("$other.value + 1")).toBe(4);
      expect(run('$["x-total"]')).toBe(8);
      expect(run("$.items[0].size")).toBe(5);
      expect(run("$.items[-1].name")).toBe("d");
      expect(run("$.items.length")).toBe(4);
      expect(run("$main.total")).toBe(10);
    });

    it("never returns lists or objects", () => {
      expect(run("$.items")).toBeNull();
      expect(run("$")).toBeNull();
      expect(run("$.map")).toBeNull();
    });

    it("rejects prototype keys and bad paths", () => {
      expect(() => parseExpression("$.__proto__.x")).toThrow(ExpressionError);
      expect(() => parseExpression("$.constructor")).toThrow(ExpressionError);
      expect(() => parseExpression("$.")).toThrow(ExpressionError);
      expect(() => parseExpression("$.a[?(@.x)]")).toThrow(ExpressionError);
    });

    it("reports used sources", () => {
      expect(parseExpression("$.a + $other.b")).toMatchObject({ sources: ["other"], usesDefaultSource: true });
      expect(parseExpression("$x.a + $y.b")).toMatchObject({ sources: ["x", "y"], usesDefaultSource: false });
      expect(parseExpression("1 + 2")).toMatchObject({ sources: [], usesDefaultSource: false });
    });
  });

  describe("functions", () => {
    it("counts lists, filtered lists and object keys", () => {
      expect(run("count($.items)")).toBe(4);
      expect(run('count($.items, @.status == "up")')).toBe(3);
      expect(run("count($.items, @.enabled)")).toBe(2);
      expect(run("count($.items, !@.enabled)")).toBe(2);
      expect(run('count($.items, @.status != "up" || @.size > 6)')).toBe(1);
      expect(run('count($.items, @.status == "up" && @.size >= 5)')).toBe(1);
      expect(run("count($.map)")).toBe(3);
      expect(run("count($.name)")).toBeNull();
      expect(run("count($.missing)")).toBeNull();
      expect(run("count($other.list, @.n > $.zero)")).toBe(2);
    });

    it("sums, averages and finds min and max, skipping missing values", () => {
      expect(run("sum($.items, @.size)")).toBe(15);
      expect(run('sum($.items, @.size, @.status == "up")')).toBe(8);
      expect(run("sum($.map)")).toBe(6);
      expect(run("avg($.items, @.size)")).toBe(5);
      expect(run("min($.items, @.size)")).toBe(3);
      expect(run("max($.items, @.size)")).toBe(7);
      expect(run("avg($.items, @.missing)")).toBeNull();
      expect(run("sum($.items, @.missing)")).toBe(0);
      expect(run("sum($.name)")).toBeNull();
    });

    it("supports nested lists and the document root inside item arguments", () => {
      expect(run("count($.items, @.size > $.used)")).toBe(2);
      expect(run("count($.items, count(@.tags) > 0)")).toBe(1);
    });

    it("rounds, coalesces, converts and chooses", () => {
      expect(run("round(10 / 3, 2)")).toBe(3.33);
      expect(run("round(2.5)")).toBe(3);
      expect(run("round($.name)")).toBeNull();
      expect(run("coalesce($.missing, $.nothing, $.name)")).toBe("nas");
      expect(run("coalesce($.missing, $.nothing)")).toBeNull();
      expect(run("coalesce($.zero, 5)")).toBe(0);
      expect(run('number("12") + 1')).toBe(13);
      expect(run("number($.name)")).toBeNull();
      expect(run('if($.total > 5, "big", "small")')).toBe("big");
      expect(run("if($.zero, 1, 2)")).toBe(2);
      expect(run("if($.used > 0, $.total / $.used, 0)")).toBe(2.5);
    });

    it("reads widget options and changes case", () => {
      expect(run("{count} + 1")).toBe(4);
      expect(run("{email}")).toBe("Me@Example.com");
      expect(run("{empty}")).toBeNull();
      expect(run("{missing}")).toBeNull();
      expect(run('lower("AbC") + upper("x")')).toBe("abcX");
      expect(run("lower($.missing)")).toBeNull();
      expect(run("lower($.items)")).toBeNull();
      expect(run("count($.items, lower(@.name) == lower({email}))")).toBe(0);
      expect(run('count($.items, upper(@.name) == upper("A"))')).toBe(1);
    });

    it("reads the current time, parses timestamps and checks containment", () => {
      const before = Date.now();
      expect(run("now()")).toBeGreaterThanOrEqual(before);
      expect(run("now()")).toBeLessThanOrEqual(Date.now());
      expect(run('timestamp("2026-01-01T00:00:00Z")')).toBe(Date.UTC(2026, 0, 1));
      expect(run("timestamp(1700000000000)")).toBe(1700000000000);
      expect(run('timestamp("not a date")')).toBeNull();
      expect(run('contains("hello world", "lo w")')).toBe(true);
      expect(run('contains("hello", "x")')).toBe(false);
      expect(run('contains($.items, "x")')).toBe(false);
    });

    it("picks the value of the first matching list item and collects nested lists", () => {
      expect(run('pick($.items, @.status == "down", @.name)')).toBe("b");
      expect(run('pick($.items, @.status == "missing", @.name)')).toBeNull();
      expect(run("pick($.missing, true, @)")).toBeNull();
      const sources = { main: { groups: [{ ids: [1, 2] }, { ids: [3] }, { ids: "no list" }] } };
      expect(run("count(collect($.groups, @.ids))", sources)).toBe(3);
    });

    it("capitalizes text and joins lists", () => {
      expect(run('capitalize("hello")')).toBe("Hello");
      expect(run("capitalize($.missing)")).toBeNull();
      const sources = { main: { tags: ["a", "b", "c"] } };
      expect(run('join($.tags, ", ")', sources)).toBe("a, b, c");
      expect(run('join($.name, ", ")')).toBeNull();
    });

    it("reads response headers of a named request", () => {
      const context = {
        sources: SOURCES,
        defaultSource: "main",
        options: {},
        headers: { main: { "x-total-count": "42" } },
      };
      expect(evaluateExpression(parseExpression('header("main", "X-Total-Count")'), context)).toBe("42");
      expect(evaluateExpression(parseExpression('header("main", "missing")'), context)).toBeNull();
    });

    it("compares numbers, strings and literals", () => {
      expect(run("$.total > 9")).toBe(true);
      expect(run('$.name == "nas"')).toBe(true);
      expect(run('$.name < "z"')).toBe(true);
      expect(run("$.missing > 1")).toBe(false);
      expect(run("$.missing == null")).toBe(true);
      expect(run("true && false")).toBe(false);
      expect(run("false || true")).toBe(true);
    });
  });

  describe("validation", () => {
    it.each([
      ["", "non-empty"],
      ["1 +", "ends unexpectedly"],
      ["(1 + 2", 'expected ")"'],
      ["1 2", "unexpected"],
      ["foo(1)", 'unknown function "foo"'],
      ["constructor(1)", 'unknown function "constructor"'],
      ["count()", "arguments"],
      ["round(1, 2, 3)", "arguments"],
      ["@.a", '"@" can only be used'],
      ["count(@.a)", '"@" can only be used'],
      ["sum($.a, @.b) + @.c", '"@" can only be used'],
      ['"open', "unclosed string"],
      ["1 # 2", 'unexpected "#"'],
      ["a", "unknown function"],
      ["{", "widget option name"],
      ["{a b}", "widget option name"],
      ["x".repeat(501), "longer than"],
      [`${"(".repeat(30)}1${")".repeat(30)}`, "nested too deeply"],
    ])("rejects %j", (expression, message) => {
      expect(() => parseExpression(expression)).toThrow(message);
    });

    it("rejects non-strings", () => {
      expect(() => parseExpression(undefined)).toThrow(ExpressionError);
      expect(() => parseExpression(5)).toThrow(ExpressionError);
    });
  });

  it.each([
    ['unitBytes("2.5 M")', 2.5 * 1024 * 1024],
    ['unitBytes("512 B")', 512],
    ['unitBytes("1.2 G")', 1.2 * 1024 ** 3],
    ['unitBytes("7 X")', 0],
    ["unitBytes(5)", null],
  ])("evaluates %s", (source, expected) => {
    expect(evaluateExpression(parseExpression(source), {})).toEqual(expected);
  });
});

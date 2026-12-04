import { describe, expect, it } from "vitest";

import getJsonPath, { JsonPathError, evaluateJsonPath, parseJsonPath } from "./jsonpath";

describe("utils/declarative/jsonpath", () => {
  const data = { total: 3, "a b": { c: 1 }, items: [{ name: "x" }, { name: "y" }], text: "abc", zero: 0 };

  it("reads the document, keys, quoted keys and indexes", () => {
    expect(getJsonPath("$", data)).toBe(data);
    expect(getJsonPath("$.total", data)).toBe(3);
    expect(getJsonPath('$["a b"].c', data)).toBe(1);
    expect(getJsonPath("$['a b']['c']", data)).toBe(1);
    expect(getJsonPath("$.items[0].name", data)).toBe("x");
    expect(getJsonPath("$.items[-1].name", data)).toBe("y");
    expect(getJsonPath("$.zero", data)).toBe(0);
  });

  it("supports length on arrays and strings", () => {
    expect(getJsonPath("$.items.length", data)).toBe(2);
    expect(getJsonPath("$.text.length", data)).toBe(3);
    expect(getJsonPath("$.length", [1, 2, 3])).toBe(3);
  });

  it("returns null for missing values instead of throwing", () => {
    expect(getJsonPath("$.missing.deep", data)).toBeNull();
    expect(getJsonPath("$.items[5].name", data)).toBeNull();
    expect(getJsonPath("$.total[0]", data)).toBeNull();
    expect(getJsonPath("$.items.name", data)).toBeNull();
    expect(getJsonPath("$.a", null)).toBeNull();
  });

  it("does not read inherited properties", () => {
    expect(getJsonPath("$.toString", data)).toBeNull();
    expect(getJsonPath("$.hasOwnProperty", data)).toBeNull();
  });

  it("rejects prototype keys and unsupported syntax", () => {
    expect(() => parseJsonPath("$.__proto__")).toThrow(JsonPathError);
    expect(() => parseJsonPath('$["constructor"]')).toThrow(JsonPathError);
    expect(() => parseJsonPath("$.a.prototype")).toThrow(JsonPathError);
    expect(() => parseJsonPath("total")).toThrow(JsonPathError);
    expect(() => parseJsonPath("$.items[*]")).toThrow(JsonPathError);
    expect(() => parseJsonPath("$..name")).toThrow(JsonPathError);
    expect(() => parseJsonPath("$.items[0")).toThrow(JsonPathError);
    expect(() => parseJsonPath("$[?(@.a)]")).toThrow(JsonPathError);
    expect(() => parseJsonPath(undefined)).toThrow(JsonPathError);
  });
  it("takes an array index from a widget option", () => {
    const segments = parseJsonPath("$.items[{tuner}].name");
    expect(evaluateJsonPath(segments, data, { tuner: 1 })).toBe("y");
    expect(evaluateJsonPath(segments, data, {})).toBe("x");
    expect(evaluateJsonPath(segments, data, { tuner: "abc" })).toBeNull();
    expect(() => parseJsonPath("$.items[{1bad}]")).toThrow(JsonPathError);
  });
});

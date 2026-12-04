import { describe, expect, it } from "vitest";

import {
  TemplateError,
  fillBody,
  fillHeaderValue,
  fillPath,
  fillTemplate,
  matchesWhen,
  resolveOptions,
  templateOptions,
} from "./template";

describe("utils/declarative/template", () => {
  const options = { id: "a/b?c", token: "t0k", count: 5, nested: { a: 1 }, empty: "" };

  it("lists the options a template uses", () => {
    expect(templateOptions("/api/{id}/{count}")).toEqual(["id", "count"]);
    expect(templateOptions("plain")).toEqual([]);
  });

  it("fills placeholders and url-encodes path values", () => {
    expect(fillTemplate("Token {token}", options)).toBe("Token t0k");
    expect(fillPath("/api/items/{id}/{count}", options)).toBe("/api/items/a%2Fb%3Fc/5");
  });

  it("fails on missing, empty or non-scalar options without echoing values", () => {
    expect(() => fillTemplate("{missing}", options)).toThrow('missing widget option "missing"');
    expect(() => fillTemplate("{empty}", options)).toThrow(TemplateError);
    expect(() => fillTemplate("{nested}", options)).toThrow("must be a scalar");
  });

  it("rejects line breaks in header values", () => {
    expect(() => fillHeaderValue("Bearer {token}", { token: "x\r\nX-Evil: 1" })).toThrow(TemplateError);
    expect(fillHeaderValue("Bearer {token}", options)).toBe("Bearer t0k");
  });

  it("fills JSON bodies structurally", () => {
    expect(fillBody({ a: "{token}", b: ["{count}", 2], c: true, d: null }, options)).toEqual({
      a: "t0k",
      b: ["5", 2],
      c: true,
      d: null,
    });
    expect(fillBody({ q: '{token}"}' }, { token: '"x' })).toEqual({ q: '"x"}' });
  });

  it("refuses dot segments from options so a path can not leave its prefix", () => {
    expect(() => fillPath("/api/{id}/x", { id: ".." })).toThrow("dot path segment");
    expect(() => fillPath("/api/{id}/x", { id: "." })).toThrow(TemplateError);
    expect(fillPath("/api/{id}", { id: "a.b" })).toBe("/api/a.b");
    expect(fillPath("/api/{id}", { id: "%2e%2e" })).toBe("/api/%252e%252e");
  });

  describe("options and conditions", () => {
    const declared = { version: { default: 2, values: [1, 2] }, mode: { default: "fast" } };

    it("applies defaults for missing or empty options and keeps given ones", () => {
      expect(resolveOptions(declared, { url: "u" })).toEqual({ url: "u", version: 2, mode: "fast" });
      expect(resolveOptions(declared, { version: "", mode: null })).toEqual({ version: 2, mode: "fast" });
      expect(resolveOptions(declared, { version: 1, mode: "slow" })).toEqual({ version: 1, mode: "slow" });
      expect(resolveOptions(undefined, { a: 1 })).toEqual({ a: 1 });
    });

    it("rejects values outside the allowed list without echoing the value", () => {
      expect(() => resolveOptions(declared, { version: "secret-3" })).toThrow(
        'widget option "version" must be one of: 1, 2',
      );
      expect(() => resolveOptions(declared, { version: "secret-3" })).not.toThrow(/secret-3/);
      expect(resolveOptions(declared, { version: "2" }).version).toBe("2");
    });

    it("matches conditions as text, set or not set", () => {
      expect(matchesWhen(undefined, {})).toBe(true);
      expect(matchesWhen({ version: 2 }, { version: "2" })).toBe(true);
      expect(matchesWhen({ version: 2 }, { version: 3 })).toBe(false);
      expect(matchesWhen({ version: 2 }, {})).toBe(false);
      expect(matchesWhen({ key: true }, { key: "abc" })).toBe(true);
      expect(matchesWhen({ key: true }, { key: "" })).toBe(false);
      expect(matchesWhen({ key: false }, {})).toBe(true);
      expect(matchesWhen({ key: false }, { key: "abc" })).toBe(false);
      expect(matchesWhen({ key: true, version: 1 }, { key: "abc", version: 2 })).toBe(false);
    });
  });
});

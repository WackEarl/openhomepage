import { describe, expect, it } from "vitest";

import { TemplateError, fillBody, fillHeaderValue, fillPath, fillTemplate, templateOptions } from "./template";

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
});

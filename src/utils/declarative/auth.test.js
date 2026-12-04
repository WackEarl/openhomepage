import { describe, expect, it } from "vitest";

import buildAuthHeaders from "./auth";

describe("utils/declarative/auth", () => {
  const options = { username: "user", password: "pa:ss", key: "abc", token: "tok", secret: "s" };

  it("sends nothing for none or a missing auth block", () => {
    expect(buildAuthHeaders(undefined, options)).toEqual({});
    expect(buildAuthHeaders({ type: "none" }, options)).toEqual({});
  });

  it("builds basic auth from username and password by default", () => {
    expect(buildAuthHeaders({ type: "basic" }, options)).toEqual({
      Authorization: `Basic ${Buffer.from("user:pa:ss").toString("base64")}`,
    });
    expect(buildAuthHeaders({ type: "basic", username: "{token}", password: "{secret}" }, options)).toEqual({
      Authorization: `Basic ${Buffer.from("tok:s").toString("base64")}`,
    });
  });

  it("builds bearer auth from key by default", () => {
    expect(buildAuthHeaders({ type: "bearer" }, options)).toEqual({ Authorization: "Bearer abc" });
    expect(buildAuthHeaders({ type: "bearer", token: "{token}" }, options)).toEqual({ Authorization: "Bearer tok" });
  });

  it("builds a custom header", () => {
    expect(buildAuthHeaders({ type: "header", name: "X-Api-Key", value: "{key}" }, options)).toEqual({
      "X-Api-Key": "abc",
    });
  });

  it("rejects unknown auth types and header injection", () => {
    expect(() => buildAuthHeaders({ type: "cookie" }, options)).toThrow("unsupported auth type");
    expect(() => buildAuthHeaders({ type: "bearer" }, { key: "a\nb" })).toThrow("line breaks");
  });
});

import { readFileSync } from "fs";
import http from "node:http";
import path from "path";
import { loadYaml } from "utils/config/yaml";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateDefinition } from "./definition";
import { evaluateDefinition } from "./handler";
import { clearTokenCache } from "./login";
// Wiki-Go widget: declarative definition with a session cookie login (tokenFrom: cookie).
vi.mock("utils/logger", () => ({ default: () => ({ debug: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() }) }));
vi.mock("utils/config/service-helpers", () => ({ default: vi.fn() }));
const EXAMPLE = path.join(process.cwd(), "docs/widgets/declarative/wikigo.yaml");
const definition = validateDefinition(loadYaml(readFileSync(EXAMPLE, "utf8")), "wikigo");
function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}
// Minimal Wiki-Go mock: POST /api/login sets session cookies, GET /api/documents/list needs the session cookie
// and an editor or admin role.
function wikiGo({ role = "editor", documents = [], expireSessions = 0, loginCookies } = {}) {
  const state = { logins: 0, listCalls: 0, validSessions: new Set(), listCookies: [], expireSessions };
  const handler = (req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.method === "POST" && req.url === "/api/login") {
        const { username, password } = JSON.parse(body || "{}");
        if (username !== "editor" || password !== "pw") {
          res.statusCode = 401;
          res.end('{"success":false,"message":"Invalid credentials"}');
          return;
        }
        state.logins += 1;
        const token = `sess-${state.logins}`;
        state.validSessions.add(token);
        res.setHeader(
          "Set-Cookie",
          loginCookies ?? [
            `session_user=${username}; Path=/; Secure; SameSite=Lax`,
            `session_token=${token}; Path=/; HttpOnly; Secure; SameSite=Lax`,
          ],
        );
        res.end('{"success":true,"message":"Login successful"}');
        return;
      }
      if (req.url === "/api/documents/list") {
        state.listCalls += 1;
        const cookie = req.headers.cookie ?? "";
        state.listCookies.push(cookie);
        const match = cookie.match(/(?:^|;\s*)session_token=([^;]+)/);
        let signedIn = match && state.validSessions.has(match[1]);
        if (signedIn && state.expireSessions > 0) {
          state.expireSessions -= 1;
          state.validSessions.delete(match[1]);
          signedIn = false;
        }
        if (!signedIn || !["editor", "admin"].includes(role)) {
          res.statusCode = 401;
          res.end('{"success":false,"message":"Unauthorized. Admin or editor access required.","documents":null}');
          return;
        }
        res.end(JSON.stringify({ success: true, documents }));
        return;
      }
      res.statusCode = 404;
      res.end("{}");
    });
  };
  return { state, handler };
}
describe("wikigo declarative widget", () => {
  beforeEach(() => {
    clearTokenCache();
  });
  it("validates the cookie login of the example definition", () => {
    expect(definition.auth).toMatchObject({
      type: "login",
      tokenFrom: "cookie",
      cookie: "session_token",
      header: "Cookie",
      value: "session_token={token}",
    });
    expect(definition.fields.pages.label).toBe("plugins:wikigo.pages");
  });
  it("signs in, sends the session cookie and counts the pages", async () => {
    const wiki = wikiGo({
      documents: [
        { title: "Home", path: "/pages/home" },
        { title: "Netzplan", path: "/haus/netzplan" },
        { title: "Backup", path: "/server/backup" },
      ],
    });
    const server = await listen(wiki.handler);
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      const result = await evaluateDefinition(definition, { url, username: "editor", password: "pw" });
      expect(result.values).toEqual({ pages: 3 });
      expect(wiki.state.logins).toBe(1);
      expect(wiki.state.listCookies[0]).toContain("session_token=sess-1");
      // The session is cached, a second refresh does not log in again.
      await evaluateDefinition(definition, { url, username: "editor", password: "pw" });
      expect(wiki.state.logins).toBe(1);
    } finally {
      server.close();
    }
  });
  it("shows 0 pages for an empty wiki (documents: null)", async () => {
    const wiki = wikiGo({ documents: null });
    const server = await listen(wiki.handler);
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      const result = await evaluateDefinition(definition, { url, username: "editor", password: "pw" });
      expect(result.values).toEqual({ pages: 0 });
    } finally {
      server.close();
    }
  });
  it("logs in again once when the session has expired", async () => {
    const wiki = wikiGo({ documents: [{ title: "Home", path: "/pages/home" }], expireSessions: 1 });
    const server = await listen(wiki.handler);
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      const result = await evaluateDefinition(definition, { url, username: "editor", password: "pw" });
      expect(result.values).toEqual({ pages: 1 });
      expect(wiki.state.logins).toBe(2);
    } finally {
      server.close();
    }
  });
  it("reports a failed login without exposing the response", async () => {
    const wiki = wikiGo();
    const server = await listen(wiki.handler);
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      await expect(
        evaluateDefinition(definition, { url, username: "editor", password: "wrong" }),
      ).rejects.toMatchObject({ status: 401, message: "Login failed with HTTP 401" });
    } finally {
      server.close();
    }
  });
});
async function withWiki(options, run) {
  const wiki = wikiGo(options);
  const server = await listen(wiki.handler);
  try {
    return await run(`http://127.0.0.1:${server.address().port}`, wiki);
  } finally {
    server.close();
  }
}
describe("wikigo cookie login errors", () => {
  beforeEach(() => {
    clearTokenCache();
  });
  it("fails when the login response does not set the session cookie", async () => {
    await withWiki({ loginCookies: ["session_user=editor; Path=/"] }, async (url) => {
      await expect(evaluateDefinition(definition, { url, username: "editor", password: "pw" })).rejects.toMatchObject({
        status: 502,
        message: 'Login response did not set the cookie "session_token"',
      });
    });
  });
  it("rejects a session cookie whose value could add other cookies", async () => {
    await withWiki({ loginCookies: ["session_token=abc, admin=1; Path=/"] }, async (url, wiki) => {
      await expect(evaluateDefinition(definition, { url, username: "editor", password: "pw" })).rejects.toMatchObject({
        status: 502,
        message: 'Login response did not set the cookie "session_token"',
      });
      expect(wiki.state.listCalls).toBe(0);
    });
  });
  it("shows an error for a viewer account, which may not list documents", async () => {
    await withWiki({ role: "viewer" }, async (url, wiki) => {
      await expect(evaluateDefinition(definition, { url, username: "editor", password: "pw" })).rejects.toMatchObject({
        status: 401,
      });
      // One re-login at most, the requests are not repeated endlessly.
      expect(wiki.state.logins).toBe(2);
    });
  });
});
describe("declarative login with tokenFrom cookie", () => {
  const base = {
    schemaVersion: 1,
    id: "demo",
    requests: { list: { path: "/api/list" } },
    fields: { total: { source: "list", path: "$.total" } },
  };
  it.each([
    [{ tokenFrom: "header", cookie: "s" }, "auth.tokenFrom must be one of body, cookie"],
    [{ tokenFrom: "cookie" }, "auth.cookie must be a non-empty string"],
    [{ tokenFrom: "cookie", cookie: "bad name" }, "auth.cookie is not a valid cookie name"],
    [{ tokenFrom: "cookie", cookie: "s", token: "$.token" }, 'cannot be used with tokenFrom "cookie"'],
    [{ cookie: "s" }, 'auth.cookie needs tokenFrom "cookie"'],
  ])("rejects invalid cookie login %j", (auth, message) => {
    expect(() =>
      validateDefinition({ ...base, auth: { type: "login", request: { path: "/api/login" }, ...auth } }, "demo"),
    ).toThrow(message);
  });
  it("keeps the body token defaults without tokenFrom", () => {
    const validated = validateDefinition({ ...base, auth: { type: "login", request: { path: "/api/login" } } }, "demo");
    expect(validated.auth).toMatchObject({ tokenFrom: "body", token: "$.token", header: "Authorization" });
    expect(validated.auth.cookie).toBeUndefined();
  });
});

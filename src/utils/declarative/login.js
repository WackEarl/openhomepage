import { createHash } from "crypto";

import { evaluateJsonPath, parseJsonPath } from "./jsonpath";
import { TemplateError, fillBody, fillHeaderValue, fillPath, fillTemplate } from "./template";

// Server-side token cache for declarative widgets with `auth.type: login`. Tokens never leave the
// server: they are only used for request headers and are not part of the widget response.
const tokens = new Map();
const pending = new Map();

export class LoginError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function clearTokenCache() {
  tokens.clear();
  pending.clear();
}

// One cache entry per widget type, service base url and filled login request. The filled request
// contains the credentials, so changed credentials get a new entry. Definition headers and a fixed
// login host are part of the request too. Only a hash is kept as key.
export function tokenCacheKey(definition, base, options) {
  const { request } = definition.auth;
  const material = JSON.stringify([
    definition.id,
    base?.origin ?? null,
    base?.pathname ?? null,
    request.host ?? null,
    request.method,
    fillPath(request.path, options),
    Object.entries(request.query ?? {}).map(([key, value]) => [key, fillTemplate(value, options)]),
    request.body === undefined ? null : fillBody(request.body, options),
    Object.entries(definition.headers ?? {}).map(([name, value]) => [name, fillHeaderValue(value, options)]),
  ]);
  return createHash("sha256").update(material).digest("hex");
}

// Expired tokens are never used again, so they are removed whenever a new one is stored.
function dropExpiredTokens(currentTime) {
  tokens.forEach((entry, key) => {
    if (entry.expires <= currentTime) tokens.delete(key);
  });
}

export function invalidateToken(key) {
  tokens.delete(key);
}

async function fetchToken(definition, base, options, send) {
  const { auth } = definition;
  let response;
  try {
    response = await send("login", auth.request);
  } catch (error) {
    // A missing widget option is a configuration problem and says which option.
    if (error instanceof TemplateError) throw error;
    throw new LoginError("Login request failed (network error, timeout or refused redirect)", 502);
  }
  if (response.status < 200 || response.status >= 300) {
    // The login response body is not passed on, it may echo credentials.
    throw new LoginError(`Login failed with HTTP ${response.status}`, response.status);
  }
  if (auth.tokenFrom === "cookie") {
    const token = cookieFromHeaders(response.headers, auth.cookie);
    if (token === null) {
      throw new LoginError(`Login response did not set the cookie "${auth.cookie}"`, 502);
    }
    return token;
  }
  const token = evaluateJsonPath(parseJsonPath(auth.token), response.json);
  if (typeof token !== "string" || token.length === 0) {
    throw new LoginError("Login response did not contain a token", 502);
  }
  return token;
}
// Reads one cookie value from the Set-Cookie header(s) of the login response. The value is sent back
// inside a Cookie header, so values with characters that could add cookies or headers are rejected.
function cookieFromHeaders(headers, name) {
  let setCookie = headers?.["set-cookie"];
  if (headers instanceof Headers) setCookie = headers.getSetCookie?.() ?? headers.get("set-cookie");
  if (!setCookie) return null;
  for (const entry of [setCookie].flat()) {
    if (typeof entry !== "string") continue;
    const pair = entry.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator === -1 || pair.slice(0, separator).trim() !== name) continue;
    let value = pair.slice(separator + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    if (value.length === 0 || /[\s;,\u0000-\u001f\u007f]/.test(value)) return null;
    return value;
  }
  return null;
}

// Returns a cached token or logs in. Concurrent callers share one login request.
export async function getToken(definition, base, options, send, { now = Date.now } = {}) {
  const key = tokenCacheKey(definition, base, options);
  const cached = tokens.get(key);
  if (cached && cached.expires > now()) return { key, token: cached.token };

  if (!pending.has(key)) {
    pending.set(
      key,
      fetchToken(definition, base, options, send)
        .then((token) => {
          dropExpiredTokens(now());
          tokens.set(key, { token, expires: now() + definition.auth.ttl * 1000 });
          return token;
        })
        .finally(() => pending.delete(key)),
    );
  }
  return { key, token: await pending.get(key) };
}

export function loginHeaders(definition, options, token) {
  const { auth } = definition;
  return { [auth.header]: fillHeaderValue(auth.value, { ...options, token }) };
}

// Whether a response means the token is no longer valid and a single re-login should be tried.
export function needsRelogin(definition, name, response) {
  const { auth } = definition;
  if (auth.retryStatus.includes(response.status)) return true;
  if (auth.retryIfEmpty?.source === name && response.status >= 200 && response.status < 300) {
    const value = evaluateJsonPath(parseJsonPath(auth.retryIfEmpty.path), response.json);
    return Array.isArray(value) && value.length === 0;
  }
  return false;
}

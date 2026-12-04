import { fillHeaderValue } from "./template";

export const AUTH_TYPES = ["none", "basic", "bearer", "header", "login"];

// Returns the request headers for the definition's auth block. Values are taken from the service's
// widget options on the server only; nothing here is ever sent to the browser.
export default function buildAuthHeaders(auth, options) {
  const type = auth?.type ?? "none";

  switch (type) {
    case "none":
      return {};
    case "basic": {
      const username = fillHeaderValue(auth.username ?? "{username}", options);
      const password = fillHeaderValue(auth.password ?? "{password}", options);
      return { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}` };
    }
    case "bearer":
      return { Authorization: `Bearer ${fillHeaderValue(auth.token ?? "{key}", options)}` };
    case "header":
      return { [auth.name]: fillHeaderValue(auth.value, options) };
    case "login":
      // added per request by the handler once a token was fetched (see login.js)
      return {};
    default:
      throw new Error(`unsupported auth type "${type}"`);
  }
}

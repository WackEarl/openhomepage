const summary = {
  queries: { total: 12345, blocked: 2345, percent_blocked: 18.99554 },
  gravity: { domains_being_blocked: 98765 },
};

const parityCase = {
  type: "pihole",
  widget: { url: "http://pihole.example", key: "ph-key", version: 6 },
  deviations: {
    blocks: {
      "pihole.blocked": {
        reason:
          "The built-in widget appends the API percentage with toPrecision(3) (3 significant digits), the definition computes the percentage from blocked/total with at most 2 decimals. Rounded display can differ in the last digit.",
        ignoreValue: true,
      },
      "pihole.blocked_percent": {
        reason:
          "The built-in widget applies toPrecision(3) to the percentage, the engine has no toPrecision. Rounded display can differ in the last digit.",
        ignoreValue: true,
      },
    },
  },
  upstream: ({ method, path, body, headers }) => {
    if (method === "POST" && path === "/api/auth") {
      return body.password === "ph-key" ? { session: { valid: true, sid: "sid-1", validity: 1800 } } : undefined;
    }
    if (path === "/api/stats/summary" && headers["X-FTL-SID"] === "sid-1") return summary;
    return undefined;
  },
};

export default parityCase;

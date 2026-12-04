const summary = {
  queries: { total: 12345, blocked: 2345, percent_blocked: 18.99554 },
  gravity: { domains_being_blocked: 98765 },
};

function normalizePiholePercent(value) {
  return String(value).replace(/common\.percent\(([^;)]+)(?:; \{[^}]*\})?\)/g, (_, number) => {
    return `common.percent(${Number(number).toPrecision(3)})`;
  });
}

// The definition always renders blocked as numberPercent. The code widget only appends the
// percentage when blocked_percent is not selected. Compare the blocked count itself; a wrong
// number still fails. The percentage is compared on the blocked_percent block.
function normalizePiholeBlocked(value) {
  const match = /common\.number\((-?\d+(?:\.\d+)?)\)/.exec(String(value));
  return match ? match[1] : value;
}

const parityCase = {
  type: "pihole",
  widget: { url: "http://pihole.example", key: "ph-key", version: 6 },
  deviations: {
    blocks: {
      "pihole.blocked": {
        reason:
          "The built-in widget appends the API percentage with toPrecision(3) only when blocked_percent is not selected; the definition always shows blocked as numberPercent. The test compares the blocked count. Rounded display of the appended percentage can also differ in the last digit.",
        normalize: normalizePiholeBlocked,
      },
      "pihole.blocked_percent": {
        reason:
          "The built-in widget applies toPrecision(3) to the percentage, the engine has no toPrecision. Rounded display can differ in the last digit.",
        normalize: normalizePiholePercent,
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

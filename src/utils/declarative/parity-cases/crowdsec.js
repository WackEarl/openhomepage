const alerts = (count) => Array.from({ length: count }, () => ({}));

const parityCase = {
  type: "crowdsec",
  // The code widget formats the alert count as a number, the YAML value is plain text with a "+" at the limit.
  // The count is never above the request limit of 500, so there is no thousands separator to show.
  deviations: {
    normalize:
      "The code widget formats the alert count as a number, the YAML value is plain text with a plus at the limit. The count is never above the request limit of 500, so there is no thousands separator to show.",
  },
  normalize: (value) => (typeof value === "string" ? value.replace(/^common\.number\((\d+)\)(\+?)$/, "$1$2") : value),
  runs: [
    { name: "few alerts", widget: { url: "http://crowdsec.example", username: "machine", password: "pw" }, count: 3 },
    {
      name: "alert limit reached",
      widget: { url: "http://crowdsec.example", username: "machine", password: "pw" },
      count: 500,
    },
  ].map((run) => ({
    ...run,
    upstream: ({ method, path, query, body, headers }) => {
      if (method === "POST" && path === "/v1/watchers/login") {
        return body.machine_id === "machine" && body.password === "pw"
          ? { token: "tok", expire: new Date(Date.now() + 3_600_000).toISOString() }
          : undefined;
      }
      if (headers.Authorization !== "Bearer tok") return undefined;
      if (path === "/v1/alerts" && query.decision_type === "ban") return alerts(7);
      if (path === "/v1/alerts") return alerts(run.count);
      return undefined;
    },
  })),
};

export default parityCase;

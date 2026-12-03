const HOUR = 60 * 60 * 1000;
const recent = Date.now() - 2 * HOUR;
const old = Date.now() - 72 * HOUR;

const parityCase = {
  type: "authentik",
  runs: [
    { name: "version 1", widget: { url: "http://authentik.example", key: "ak" } },
    { name: "version 2", widget: { url: "http://authentik.example", key: "ak", version: 2 } },
  ],
  upstream: ({ path, query }) => {
    if (path === "/api/v3/core/users/") return { pagination: { count: 42 } };
    if (path === "/api/v3/events/events/per_month/") {
      const base = query.action === "login" ? 5 : 1;
      return [
        { x_cord: old, y_cord: 100 },
        { x_cord: recent, y_cord: base },
      ];
    }
    if (path === "/api/v3/events/events/volume/")
      return [
        { action: "login", count: 7 },
        { action: "login_failed", count: 2 },
        { action: "authorize_application", count: 3 },
      ];
    return undefined;
  },
};

export default parityCase;

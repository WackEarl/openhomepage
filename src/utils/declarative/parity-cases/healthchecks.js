const parityCase = {
  type: "healthchecks",
  runs: [
    {
      name: "all checks",
      widget: { url: "http://healthchecks.example", key: "hk" },
      upstream: ({ path }) =>
        path === "/api/v3/checks/"
          ? { checks: [{ status: "up" }, { status: "down" }, { status: "up" }, { status: "paused" }] }
          : undefined,
    },
    {
      name: "one check",
      widget: { url: "http://healthchecks.example", key: "hk", uuid: "abc" },
      upstream: ({ path }) =>
        path === "/api/v3/checks/abc" ? { status: "up", last_ping: "2026-12-01T10:00:00Z" } : undefined,
    },
    {
      name: "one check pinged today",
      widget: { url: "http://healthchecks.example", key: "hk", uuid: "abc" },
      upstream: ({ path }) =>
        path === "/api/v3/checks/abc" ? { status: "up", last_ping: new Date().toISOString() } : undefined,
    },
    {
      name: "one check never pinged",
      widget: { url: "http://healthchecks.example", key: "hk", uuid: "abc" },
      upstream: ({ path }) => (path === "/api/v3/checks/abc" ? { status: "new", last_ping: null } : undefined),
    },
  ],
};

export default parityCase;

const parityCase = {
  type: "syncthing",
  runs: [
    {
      name: "connections and errors",
      body: {
        connections: { connections: { a: { connected: true }, b: { connected: false }, c: { connected: true } } },
        completion: { completion: 99.5, globalBytes: 5368709120 },
        error: { errors: [{}, {}] },
      },
    },
    {
      name: "many connections and no errors",
      body: {
        connections: {
          connections: Object.fromEntries(
            Array.from({ length: 1500 }, (_, index) => [`d${index}`, { connected: true }]),
          ),
        },
        completion: { completion: 100, globalBytes: 1024 },
        error: { errors: null },
      },
    },
  ].map((run) => ({
    ...run,
    widget: { url: "http://syncthing.example", key: "sk" },
    upstream: ({ path, headers }) =>
      headers["X-API-Key"] === "sk"
        ? {
            "/rest/system/connections": run.body.connections,
            "/rest/db/completion": run.body.completion,
            "/rest/system/error": run.body.error,
          }[path]
        : undefined,
  })),
};

export default parityCase;

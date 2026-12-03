const parityCase = {
  type: "slskd",
  runs: [
    {
      name: "connected with update",
      body: {
        application: { server: { isConnected: true }, version: { isUpdateAvailable: true }, shares: { files: 1234 } },
        downloads: [{}, {}],
        uploads: [],
      },
    },
    { name: "disconnected", body: { application: {}, downloads: [], uploads: [{}] } },
  ].map((run) => ({
    ...run,
    widget: { url: "http://slskd.example", key: "sk" },
    upstream: ({ path, headers }) =>
      headers["X-API-Key"] === "sk"
        ? {
            "/api/v0/application": run.body.application,
            "/api/v0/transfers/downloads": run.body.downloads,
            "/api/v0/transfers/uploads": run.body.uploads,
          }[path]
        : undefined,
  })),
};

export default parityCase;

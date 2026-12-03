const parityCase = {
  type: "trilium",
  runs: [
    {
      name: "full metrics",
      body: { version: { app: "0.63.7" }, database: { activeNotes: 1500 }, statistics: { databaseSizeBytes: 123456 } },
    },
    { name: "empty metrics", body: {} },
  ].map((run) => ({
    ...run,
    widget: { url: "http://trilium.example", key: "tk" },
    upstream: ({ path, query, headers }) =>
      path === "/etapi/metrics" && query.format === "json" && headers.Authorization === "tk" ? run.body : undefined,
  })),
};

export default parityCase;

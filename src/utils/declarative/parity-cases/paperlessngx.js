const parityCase = {
  type: "paperlessngx",
  runs: [
    { name: "with inbox", body: { documents_inbox: 4, documents_total: 1200 } },
    { name: "empty inbox", body: { documents_inbox: 0, documents_total: 7 } },
    { name: "without inbox", body: { documents_total: 1200 } },
  ].map((run) => ({
    ...run,
    widget: { url: "http://paperless.example", key: "pk" },
    upstream: ({ path, query, headers }) =>
      path === "/api/statistics/" && query.format === "json" && headers.Authorization === "Token pk"
        ? run.body
        : undefined,
  })),
};

export default parityCase;

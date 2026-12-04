const full = {
  cleanupTotals: { itemsHandled: 10, episodesHandled: 6, moviesHandled: 3, showsHandled: 2, seasonsHandled: 4 },
  collectionSummary: { activeSizeBytes: 5000, movieSizeBytes: 3000, showSizeBytes: 2000 },
  totals: { totalSpace: 100000 },
};

const parityCase = {
  type: "maintainerr",
  runs: [
    { name: "full data", widget: { url: "http://maintainerr.example" }, body: full },
    { name: "missing sections", widget: { url: "http://maintainerr.example", username: "u", password: "p" }, body: {} },
  ].map((run) => ({ ...run, upstream: ({ path }) => (path === "/api/storage-metrics" ? run.body : undefined) })),
};

export default parityCase;

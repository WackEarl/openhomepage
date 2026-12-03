const stats = { downloading: 3, seeding: 5, total: 20, error: 1, totalDownloadSpeed: 2048, totalUploadSpeed: 1024 };
const counts = { status: { all: 20, completed: 12, errored: 2 } };
const serverState = { global_ratio: "1.5", free_space_on_disk: 5368709120 };

const parityCase = {
  type: "qui",
  runs: [
    {
      name: "all instances with counts and server state",
      widget: { url: "http://qui.example", key: "qk" },
      body: { stats, counts, serverState },
    },
    {
      name: "one instance without counts",
      widget: { url: "http://qui.example", key: "qk", instance: 2 },
      body: { stats },
    },
    {
      name: "many torrents",
      widget: { url: "http://qui.example", key: "qk", instance: 1 },
      body: {
        stats: { ...stats, total: 12345, seeding: 4000 },
        counts: { status: { all: 12345, completed: 5000, errored: 0 } },
      },
    },
  ].map((run) => ({
    ...run,
    upstream: ({ path, query, headers }) => {
      if (headers["X-API-Key"] !== "qk" || query.limit !== "1") return undefined;
      const expected = run.widget.instance
        ? `/api/instances/${run.widget.instance}/torrents`
        : "/api/torrents/cross-instance";
      return path === expected ? run.body : undefined;
    },
  })),
};

export default parityCase;

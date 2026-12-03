const statistics = { usageByUser: [{}, {}, {}], photos: 1200, videos: 80, usage: 9663676416 };

const makeUpstream =
  (server) =>
  ({ path }) => {
    if (path.endsWith("/version")) return server;
    if (
      path === "/api/server-info/statistics" ||
      path === "/api/server/statistics" ||
      path === "/api/server-info/stats"
    )
      return statistics;
    return undefined;
  };

const parityCase = {
  type: "immich",
  runs: [
    {
      name: "version 1, server 1.90",
      widget: { url: "http://immich.example", key: "ik" },
      upstream: makeUpstream({ major: 1, minor: 90 }),
    },
    {
      name: "version 2",
      widget: { url: "http://immich.example", key: "ik", version: 2 },
      upstream: makeUpstream({ major: 2, minor: 0 }),
    },
  ],
  deviations: {
    extraRequests:
      "For version 1 the definition requests both statistics endpoints, because the code widget picks one of them after seeing the server version. The definition has no data-dependent request selection.",
  },
};

export default parityCase;

const parityCase = {
  type: "sonarr",
  runs: [
    { name: "without queue list", widget: { url: "http://sonarr.example", key: "sk" } },
    { name: "with queue list", widget: { url: "http://sonarr.example", key: "sk", enableQueue: true } },
  ],
  upstream: ({ path }) =>
    ({
      "/api/v3/wanted/missing": { totalRecords: 5 },
      "/api/v3/queue": { totalRecords: 2 },
      "/api/v3/series": [{ id: 1 }, { id: 2 }, { id: 3 }],
      "/api/v3/queue/details": [{ seriesId: 1, episodeId: 9, size: 100, sizeleft: 40, status: "downloading" }],
    })[path],
};

export default parityCase;

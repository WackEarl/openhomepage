const parityCase = {
  type: "lidarr",
  widget: { url: "http://lidarr.example", key: "lk" },
  upstream: ({ path, query }) => {
    if (query.apikey !== "lk") return undefined;
    return {
      "/api/v1/wanted/missing": { totalRecords: 12 },
      "/api/v1/queue/status": { totalCount: 3 },
      "/api/v1/artist": [{}, {}, {}, {}],
    }[path];
  },
};

export default parityCase;

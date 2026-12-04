const parityCase = {
  type: "tubearchivist",
  widget: { url: "http://ta.example", key: "tk" },
  upstream: ({ path, headers }) => {
    if (headers.Authorization !== "Token tk") return undefined;
    return {
      "/api/stats/download": { pending: 3 },
      "/api/stats/video": { doc_count: 1500 },
      "/api/stats/channel": { doc_count: 0 },
      "/api/stats/playlist": {},
    }[path];
  },
};

export default parityCase;

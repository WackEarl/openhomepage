const parityCase = {
  type: "readarr",
  widget: { url: "http://readarr.example", key: "rk" },
  upstream: ({ path, query }) => {
    if (query.apikey !== "rk") return undefined;
    return {
      "/api/v1/book": [
        { statistics: { bookFileCount: 2 } },
        { statistics: { bookFileCount: 0 } },
        {},
        { statistics: { bookFileCount: 1 } },
      ],
      "/api/v1/wanted/missing": { totalRecords: 14 },
      "/api/v1/queue/status": { totalCount: 2 },
    }[path];
  },
};

export default parityCase;

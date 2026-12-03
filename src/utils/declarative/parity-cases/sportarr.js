const parityCase = {
  type: "sportarr",
  widget: { url: "http://sportarr.example", key: "sk" },
  upstream: ({ path, query }) => {
    if (query.apikey !== "sk") return undefined;
    if (path === "/api/wanted/missing" && query.page === "1" && query.pageSize === "1") return { totalRecords: 1200 };
    return { "/api/queue": [{}, {}], "/api/leagues": [{}, {}, {}] }[path];
  },
};

export default parityCase;

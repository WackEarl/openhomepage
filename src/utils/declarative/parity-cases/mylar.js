const parityCase = {
  type: "mylar",
  widget: { url: "http://mylar.example", key: "mk" },
  upstream: ({ path, query }) => {
    if (path !== "/api" || query.apikey !== "mk") return undefined;
    return {
      seriesjsonListing: { data: [{}, {}, {}] },
      getIndex: { data: [{ totalIssues: 10 }, { totalIssues: 4 }] },
      getWanted: { issues: [{}, {}] },
    }[query.cmd];
  },
};

export default parityCase;

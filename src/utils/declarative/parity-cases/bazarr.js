const parityCase = {
  type: "bazarr",
  runs: [
    { name: "api key", widget: { url: "http://bazarr.example", key: "k1" } },
    {
      name: "api key and credentials",
      widget: { url: "http://bazarr.example", key: "k1", username: "u", password: "p" },
    },
  ],
  upstream: ({ path, query }) => {
    if (query.apikey !== "k1") return undefined;
    return { "/api/episodes/wanted": { data: [], total: 7 }, "/api/movies/wanted": { data: [], total: 3 } }[path];
  },
};

export default parityCase;

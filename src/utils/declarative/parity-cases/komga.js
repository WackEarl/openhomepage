const parityCase = {
  type: "komga",
  runs: [
    { name: "version 1 with key", widget: { url: "http://komga.example", key: "kk" } },
    {
      name: "version 2 with user and password",
      widget: { url: "http://komga.example", username: "u", password: "p", version: 2 },
    },
  ],
  upstream: ({ path }) =>
    ({
      "/api/v1/libraries": [{}, { unavailable: true }, { unavailable: false }],
      "/api/v1/series": { totalElements: 50 },
      "/api/v1/series/list": { totalElements: 51 },
      "/api/v1/books": { totalElements: 1500 },
      "/api/v1/books/list": { totalElements: 1501 },
    })[path],
};

export default parityCase;

const parityCase = {
  type: "calibreweb",
  runs: [
    { name: "without credentials", widget: { url: "http://calibre.example" } },
    { name: "with credentials", widget: { url: "http://calibre.example", username: "u", password: "p" } },
  ],
  upstream: ({ path }) => (path === "/opds/stats" ? { books: 100, authors: 40, categories: 12, series: 9 } : undefined),
};

export default parityCase;

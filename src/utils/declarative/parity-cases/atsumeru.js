const parityCase = {
  type: "atsumeru",
  runs: [
    { name: "with credentials", widget: { url: "http://atsumeru.example", username: "u", password: "p" } },
    { name: "without credentials", widget: { url: "http://atsumeru.example" } },
  ],
  upstream: ({ path }) =>
    path === "/api/server/info"
      ? { stats: { total_series: 10, total_archives: 20, total_chapters: 300, total_categories: 4 } }
      : undefined,
};

export default parityCase;

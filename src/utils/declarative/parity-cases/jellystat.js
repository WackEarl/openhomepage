const parityCase = {
  type: "jellystat",
  runs: [
    { name: "default days", widget: { url: "http://jellystat.example", key: "k" } },
    { name: "configured days", widget: { url: "http://jellystat.example", key: "k", days: 7 } },
  ],
  upstream: ({ path, query, headers }) =>
    path === "/stats/getViewsByLibraryType" && headers["X-API-Token"] === "k"
      ? { Audio: Number(query.days), Movie: 2, Series: 3, Other: 4 }
      : undefined,
};

export default parityCase;

const parityCase = {
  type: "ombi",
  widget: { url: "http://ombi.example", key: "ok" },
  upstream: ({ path, headers }) =>
    path === "/api/v1/Request/count" && headers["X-API-Key"] === "ok"
      ? { pending: 3, approved: 20, available: 1500 }
      : undefined,
};

export default parityCase;

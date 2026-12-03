const parityCase = {
  type: "overseerr",
  widget: { url: "http://overseerr.example", key: "ok" },
  upstream: ({ path, headers }) =>
    path === "/api/v1/request/count" && headers["X-API-Key"] === "ok"
      ? { pending: 3, processing: 1, approved: 20, available: 1500 }
      : undefined,
};

export default parityCase;

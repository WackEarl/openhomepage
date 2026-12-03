const parityCase = {
  type: "miniflux",
  widget: { url: "http://miniflux.example", key: "mk" },
  upstream: ({ path, headers }) =>
    path === "/v1/feeds/counters" && headers["X-Auth-Token"] === "mk"
      ? { reads: { 1: 10, 2: 5 }, unreads: { 1: 3, 2: 0, 7: 4 } }
      : undefined,
};

export default parityCase;

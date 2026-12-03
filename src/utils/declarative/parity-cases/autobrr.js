const parityCase = {
  type: "autobrr",
  widget: { url: "http://autobrr.example", key: "ab-key" },
  upstream: ({ path }) =>
    ({
      "/api/release/stats": { push_approved_count: 11, push_rejected_count: 4 },
      "/api/filters": [{}, {}, {}],
      "/api/release/indexers": [{}, {}],
    })[path],
};

export default parityCase;

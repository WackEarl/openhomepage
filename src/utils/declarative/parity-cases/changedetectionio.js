const parityCase = {
  type: "changedetectionio",
  widget: { url: "http://cd.example", key: "k" },
  upstream: ({ path }) =>
    path === "/api/v1/watch"
      ? {
          a: { last_changed: 10, viewed: false },
          b: { last_changed: 10, viewed: true },
          c: { last_changed: 0, viewed: false },
          d: { last_changed: 5 },
        }
      : undefined,
};

export default parityCase;

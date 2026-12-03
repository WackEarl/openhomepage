const summary = {
  data: {
    summary: {
      a: { device: { archived: false, device_status: 0 } },
      b: { device: { archived: false, device_status: 1 } },
      c: { device: { archived: false, device_status: 2 } },
      d: { device: { archived: false, device_status: 3 } },
      e: { device: { archived: false, device_status: 9 } },
      f: { device: { archived: true, device_status: 3 } },
    },
  },
};

const parityCase = {
  type: "scrutiny",
  runs: [1, 2, 3].map((threshold) => ({
    name: `threshold ${threshold}`,
    widget: { url: "http://scrutiny.example" },
    upstream: ({ path }) =>
      path === "/api/summary"
        ? summary
        : path === "/api/settings"
          ? { settings: { metrics: { status_threshold: threshold } } }
          : undefined,
  })),
  upstream: ({ path }) => (path === "/api/summary" ? summary : undefined),
};

export default parityCase;

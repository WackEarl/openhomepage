const parityCase = {
  type: "netdata",
  widget: { url: "http://netdata.example" },
  upstream: ({ path }) => (path === "/api/v1/info" ? { alarms: { warning: 2, critical: 0 } } : undefined),
};

export default parityCase;

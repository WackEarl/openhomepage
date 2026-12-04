const parityCase = {
  type: "myspeed",
  widget: { url: "http://myspeed.example", password: "sp" },
  upstream: ({ path, query }) =>
    path === "/api/speedtests" && query.limit === "1" ? [{ download: 94.5, upload: 11.25, ping: 8 }] : undefined,
};

export default parityCase;

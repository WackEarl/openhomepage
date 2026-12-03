const parityCase = {
  type: "esphome",
  runs: [
    { name: "basic auth", widget: { url: "http://esp.example", username: "u", password: "p" } },
    { name: "cookie", widget: { url: "http://esp.example", key: "cookie-value" } },
    { name: "no auth", widget: { url: "http://esp.example" } },
  ],
  upstream: ({ path }) =>
    path === "/ping" ? { "a.yaml": true, "b.yaml": false, "c.yaml": null, "d.yaml": true, "e.yaml": false } : undefined,
};

export default parityCase;

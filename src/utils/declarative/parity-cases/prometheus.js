const parityCase = {
  type: "prometheus",
  widget: { url: "http://prometheus.example", username: "u", password: "p" },
  upstream: ({ path, query }) =>
    path === "/api/v1/targets" && query.state === "active"
      ? { data: { activeTargets: [{ health: "up" }, { health: "up" }, { health: "down" }, { health: "unknown" }] } }
      : undefined,
};

export default parityCase;

const parityCase = {
  type: "pyload",
  widget: { url: "http://pyload.example", key: "pl-key" },
  upstream: ({ path, headers }) =>
    path === "/api/status_server" && headers["X-API-Key"] === "pl-key"
      ? { pause: false, active: 2, queue: 3, total: 5, speed: 1048576, download: true, reconnect: false }
      : undefined,
};

export default parityCase;

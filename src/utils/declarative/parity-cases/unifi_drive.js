const parityCase = {
  type: "unifi_drive",
  runs: [
    {
      name: "healthy",
      widget: { url: "http://unifi.example", key: "ud-key" },
      upstream: ({ path, headers }) =>
        path === "/proxy/drive/api/v2/storage" && headers["X-API-KEY"] === "ud-key"
          ? {
              pools: [
                { capacity: 4000000000000, usage: 1000000000000, status: "fullyOperational" },
                { capacity: 2000000000000, usage: 500000000000, status: "fullyOperational" },
              ],
            }
          : undefined,
    },
    {
      name: "degraded",
      widget: { url: "http://unifi.example", key: "ud-key" },
      upstream: ({ path, headers }) =>
        path === "/proxy/drive/api/v2/storage" && headers["X-API-KEY"] === "ud-key"
          ? {
              pools: [
                { capacity: 4000000000000, usage: 1000000000000, status: "fullyOperational" },
                { capacity: 2000000000000, usage: 500000000000, status: "degraded" },
              ],
            }
          : undefined,
    },
  ],
};

export default parityCase;

const parityCase = {
  type: "headscale",
  runs: [
    {
      name: "online",
      node: {
        givenName: "laptop",
        ipAddresses: ["100.64.0.2", "fd7a::2"],
        lastSeen: "2026-12-03T10:00:00Z",
        online: true,
      },
    },
    { name: "offline", node: { givenName: "phone", ipAddresses: ["100.64.0.3"], lastSeen: "2026-11-01T10:00:00Z" } },
  ].map((run) => ({
    ...run,
    widget: { url: "http://headscale.example", key: "hk", nodeId: 7 },
    upstream: ({ path, headers }) =>
      path === "/api/v1/node/7" && headers.Authorization === "Bearer hk" ? { node: run.node } : undefined,
  })),
};

export default parityCase;

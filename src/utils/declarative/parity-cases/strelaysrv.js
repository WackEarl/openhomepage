const parityCase = {
  type: "strelaysrv",
  widget: { url: "http://relay.example" },
  upstream: ({ path }) =>
    path === "/status"
      ? { numActiveSessions: 3, numConnections: 40, bytesProxied: 123456789, kbps10s1m5m15m30m60m: [1, 2, 3, 4, 5, 6] }
      : undefined,
};

export default parityCase;

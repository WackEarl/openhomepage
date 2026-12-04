const parityCase = {
  type: "caddy",
  runs: [
    { name: "without credentials", widget: { url: "http://caddy.example" } },
    { name: "with credentials", widget: { url: "http://caddy.example", username: "u", password: "p" } },
  ],
  upstream: ({ path }) =>
    path === "/reverse_proxy/upstreams"
      ? [
          { address: "a", num_requests: 5, fails: 1 },
          { address: "b", num_requests: 7, fails: 0 },
          { address: "c", num_requests: 0, fails: 2 },
        ]
      : undefined,
};

export default parityCase;

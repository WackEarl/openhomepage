const parityCase = {
  type: "channelsdvrserver",
  runs: [
    { name: "without credentials", widget: { url: "http://dvr.example" } },
    { name: "with credentials", widget: { url: "http://dvr.example", username: "u", password: "p" } },
  ],
  upstream: ({ path }) => (path === "/dvr" ? { stats: { groups: 3, files: 40, jobs: 2, rules: 5 } } : undefined),
};

export default parityCase;

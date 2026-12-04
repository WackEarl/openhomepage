const containers = { total: 10, running: 7, stopped: 2, unhealthy: 1, unknown: 0 };
const stacks = { total: 4, running: 3, stopped: 1, down: 0, unhealthy: 0, unknown: 1 };
const servers = { healthy: 2, total: 3 };

const parityCase = {
  type: "komodo",
  runs: [
    { name: "containers", widget: { url: "http://komodo.example", key: "k", secret: "s" } },
    { name: "stacks", widget: { url: "http://komodo.example", key: "k", secret: "s", showStacks: true } },
    { name: "summary", widget: { url: "http://komodo.example", key: "k", secret: "s", showSummary: true } },
  ],
  upstream: ({ path, body }) =>
    path === "/read"
      ? { GetDockerContainersSummary: containers, GetStacksSummary: stacks, GetServersSummary: servers }[body?.type]
      : undefined,
};

export default parityCase;

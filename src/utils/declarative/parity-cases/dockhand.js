const env = (name, running, total, cpu, memory) => ({
  name,
  containers: { running, total, paused: 1, pendingUpdates: 2 },
  metrics: { cpuPercent: cpu, memoryPercent: memory },
  images: { total: 5 },
  volumes: { total: 3 },
  stacks: { running: 1, total: 2 },
  events: { today: 4 },
});

const parityCase = {
  type: "dockhand",
  runs: [
    { name: "all environments", widget: { url: "http://dockhand.example", key: "dk" } },
    { name: "one environment", widget: { url: "http://dockhand.example", key: "dk", environment: "B" } },
  ],
  upstream: ({ path }) =>
    path === "/api/dashboard/stats" ? [env("a", 3, 4, 10, 50), env("b", 1, 3, 30, 70)] : undefined,
};

export default parityCase;

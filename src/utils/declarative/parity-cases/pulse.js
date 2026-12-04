const resources = {
  count: 5,
  resources: [
    { type: "node", status: "online" },
    { type: "node", status: "offline" },
    { type: "vm", status: "running" },
    { type: "vm", status: "stopped" },
    { type: "container", status: "running" },
  ],
};
const statsOnly = { count: 3, stats: { byType: { node: 1, vm: 2, container: 0 } } };
const summary = { nodes: 2, vms: 4, containers: 3 };

const parityCase = {
  type: "pulse",
  runs: [
    {
      name: "version 1",
      widget: { url: "http://pulse.example", key: "pk" },
      upstream: ({ path }) => (path === "/api/resources" ? resources : undefined),
    },
    {
      name: "version 1 stats only",
      widget: { url: "http://pulse.example", key: "pk" },
      upstream: ({ path }) => (path === "/api/resources" ? statsOnly : undefined),
    },
    {
      name: "version 2",
      widget: { url: "http://pulse.example", key: "pk", version: 2 },
      upstream: ({ path }) => (path === "/api/state/summary" ? summary : undefined),
    },
  ],
};

export default parityCase;

const resources = [
  { type: "node", status: "online", node: "pve1", cpu: 0.25, maxcpu: 8, mem: 4e9, maxmem: 16e9 },
  { type: "node", status: "online", node: "pve2", cpu: 0.5, maxcpu: 4, mem: 8e9, maxmem: 16e9 },
  { type: "node", status: "offline", node: "pve3", cpu: 0, maxcpu: 4, mem: 0, maxmem: 8e9 },
  { type: "qemu", template: 0, status: "running", node: "pve1" },
  { type: "qemu", template: 0, status: "stopped", node: "pve1" },
  { type: "qemu", template: 1, status: "stopped", node: "pve1" },
  { type: "qemu", template: 0, status: "running", node: "pve2" },
  { type: "lxc", template: 0, status: "running", node: "pve2" },
  { type: "lxc", template: 0, status: "stopped", node: "pve2" },
  { type: "storage", node: "pve1" },
];

const parityCase = {
  type: "proxmox",
  // The code widget names its cpu and memory blocks "resources.cpu" and "resources.mem", so they cannot be selected
  // with "fields". The YAML fields are called cpu and mem. Without "fields" all four blocks are compared.
  runs: [
    { name: "whole cluster", widget: { url: "http://pve.example", username: "root@pam!homepage", password: "secret" } },
    {
      name: "one node",
      widget: { url: "http://pve.example", username: "root@pam!homepage", password: "secret", node: "pve2" },
    },
    {
      name: "offline node",
      widget: { url: "http://pve.example", username: "root@pam!homepage", password: "secret", node: "pve3" },
    },
  ].map((run) => ({ ...run, fields: ["vms", "lxc"] })),
  upstream: ({ path, headers }) =>
    path === "/api2/json/cluster/resources" && headers.Authorization === "PVEAPIToken=root@pam!homepage=secret"
      ? { data: resources }
      : undefined,
};

export default parityCase;

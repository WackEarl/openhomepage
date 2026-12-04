const sites = [
  { online: true, megabytesIn: 10, megabytesOut: 5 },
  { online: false, megabytesIn: 2.5 },
  { online: true },
];
const resources = [
  { targets: [{ healthStatus: "healthy" }, { healthStatus: "unhealthy" }] },
  { targets: [{ healthStatus: "unhealthy" }] },
  { targets: [] },
  {},
];

const parityCase = {
  type: "pangolin",
  runs: [
    {
      name: "sites and resources",
      widget: { url: "http://pangolin.example", key: "pk", org: "acme" },
      body: { sites: { data: { sites } }, resources: { data: { resources } } },
    },
    {
      name: "nothing found",
      widget: { url: "http://pangolin.example", key: "pk", org: "acme" },
      body: { sites: { data: {} }, resources: { data: {} } },
    },
  ].map((run) => ({
    ...run,
    upstream: ({ path, headers }) =>
      headers.Authorization === "Bearer pk"
        ? { "/v1/org/acme/sites": run.body.sites, "/v1/org/acme/resources": run.body.resources }[path]
        : undefined,
  })),
};

export default parityCase;

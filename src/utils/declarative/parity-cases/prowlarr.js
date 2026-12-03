const indexers = [
  { numberOfGrabs: 5, numberOfQueries: 100, numberOfFailedGrabs: 1, numberOfFailedQueries: 2 },
  { numberOfGrabs: 7, numberOfQueries: 1200, numberOfFailedGrabs: 0, numberOfFailedQueries: 3 },
];

const parityCase = {
  type: "prowlarr",
  runs: [
    { name: "indexers", widget: { url: "http://prowlarr.example", key: "pk" }, body: { indexers } },
    { name: "no indexers", widget: { url: "http://prowlarr.example", key: "pk" }, body: {} },
  ].map((run) => ({
    ...run,
    upstream: ({ path, query }) => (path === "/api/v1/indexerstats" && query.apikey === "pk" ? run.body : undefined),
  })),
};

export default parityCase;

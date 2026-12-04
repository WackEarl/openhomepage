const stats = {
  totalQueries: 1000,
  totalNoError: 800,
  totalServerFailure: 10,
  totalNxDomain: 50,
  totalRefused: 5,
  totalAuthoritative: 100,
  totalRecursive: 900,
  totalCached: 300,
  totalBlocked: 120,
  totalDropped: 2,
  totalClients: 15,
};

const defaultFieldsTechnitium = ["totalQueries", "totalServerFailure", "totalAuthoritative", "totalCached"];
const composite = [
  "totalNoError",
  "totalServerFailure",
  "totalNxDomain",
  "totalRefused",
  "totalAuthoritative",
  "totalRecursive",
  "totalCached",
  "totalBlocked",
  "totalDropped",
];

const parityCase = {
  type: "technitium",
  widget: { url: "http://technitium.example", key: "tk" },
  upstream: ({ path, query }) => {
    return path === "/api/dashboard/stats/get" ? { response: { stats } } : undefined;
  },
  runs: [
    { name: "default", widget: { url: "http://technitium.example", key: "tk" } },
    {
      name: "all counters",
      widget: {
        url: "http://technitium.example",
        key: "tk",
        fields: [...defaultFieldsTechnitium, ...composite],
      },
    },
  ],
};

export default parityCase;

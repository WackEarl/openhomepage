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
  deviations: {
    blocks: Object.fromEntries(
      composite.map((field) => [
        `technitium.${field}`,
        {
          ignoreValue: true,
          reason:
            'The code widget shows "count (percent)" where both parts are formatted by the translation functions, the definition builds the same text from rounded numbers without that formatting. Only the value of this block is not compared.',
        },
      ]),
    ),
  },
};

export default parityCase;

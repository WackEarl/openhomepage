const data = {
  data: {
    array: {
      state: "STARTED",
      capacity: { kilobytes: { free: 1000000, total: 4000000, used: 3000000 } },
      caches: [],
    },
    metrics: { memory: { active: 4000000000, available: 12000000000, percentTotal: 25 }, cpu: { percentTotal: 12.5 } },
    notifications: { overview: { unread: { total: 2 } } },
  },
};

const parityCase = {
  type: "unraid",
  widget: { url: "http://unraid.example", key: "uk" },
  upstream: ({ path }) => (path === "/graphql" ? data : undefined),
};

export default parityCase;

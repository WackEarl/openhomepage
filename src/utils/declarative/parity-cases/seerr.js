const parityCase = {
  type: "seerr",
  runs: [
    {
      name: "current version",
      widget: { url: "http://seerr.example", key: "sk" },
      upstream: ({ path }) =>
        path === "/api/v1/request/count"
          ? { pending: 1, approved: 2, completed: 3, processing: 4, available: 5 }
          : path === "/api/v1/issue/count"
            ? { open: 6, total: 7 }
            : undefined,
    },
  ],
  deviations: {
    extraRequests:
      "The definition always requests issue/count, the code widget only does so when the issues field is selected.",
  },
};

export default parityCase;

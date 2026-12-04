const parityCase = {
  type: "tdarr",
  runs: [
    {
      name: "viewable counts",
      widget: { url: "http://tdarr.example", key: "tk" },
      body: {
        table1ViewableCount: 5,
        table1Count: 50,
        table4ViewableCount: 2,
        table2ViewableCount: 7,
        table5Count: 3,
        table3ViewableCount: 1,
        table6ViewableCount: 0,
        table6Count: 4,
        sizeDiff: "12.5",
      },
    },
    {
      name: "plain counts as strings",
      widget: { url: "http://tdarr.example" },
      body: {
        table1Count: "10",
        table4Count: "1",
        table2Count: "20",
        table5Count: "2",
        table3Count: "0",
        table6Count: "0",
        sizeDiff: 3,
      },
    },
  ].map((run) => ({
    ...run,
    upstream: ({ method, path, body, headers }) =>
      method === "POST" &&
      path === "/api/v2/cruddb" &&
      body?.data?.collection === "StatisticsJSONDB" &&
      (!run.widget.key || headers["x-api-key"] === run.widget.key)
        ? run.body
        : undefined,
  })),
};

export default parityCase;

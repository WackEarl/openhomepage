const space = { user_count: 3, recipe_count: 250 };

const parityCase = {
  type: "tandoor",
  runs: [
    { name: "paginated", body: { results: [space] } },
    { name: "plain list", body: [space] },
    { name: "no space", body: [] },
  ].map((run) => ({
    ...run,
    widget: { url: "http://tandoor.example", key: "tk" },
    upstream: ({ path, headers }) => {
      if (headers.Authorization !== "Bearer tk") return undefined;
      return { "/api/space/": run.body, "/api/keyword/": { count: 12 } }[path];
    },
  })),
};

export default parityCase;

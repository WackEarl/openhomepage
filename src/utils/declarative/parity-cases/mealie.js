const parityCase = {
  type: "mealie",
  runs: [
    { name: "version 1", widget: { url: "http://mealie.example", key: "mk" } },
    { name: "version 2", widget: { url: "http://mealie.example", key: "mk", version: 2 } },
  ],
  upstream: ({ path, headers }) => {
    if (headers.Authorization !== "Bearer mk") return undefined;
    return {
      "/api/groups/statistics": { totalRecipes: 10, totalUsers: 2, totalCategories: 4, totalTags: 0 },
      "/api/households/statistics": { totalRecipes: 20, totalUsers: 0, totalCategories: 5, totalTags: 6 },
    }[path];
  },
};

export default parityCase;

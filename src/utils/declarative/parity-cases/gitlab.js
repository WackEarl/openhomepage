const parityCase = {
  type: "gitlab",
  widget: { url: "http://gitlab.example", key: "glpat-1", user_id: 42 },
  upstream: ({ path, headers }) =>
    path === "/api/v4/users/42/associations_count" && headers["PRIVATE-TOKEN"] === "glpat-1"
      ? { groups_count: 2, issues_count: 30, merge_requests_count: 4, projects_count: 1500 }
      : undefined,
};

export default parityCase;

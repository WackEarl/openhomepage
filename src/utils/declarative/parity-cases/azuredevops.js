const pipeline = (result) => ({ value: [{ result, status: "inProgress" }] });
const prs = {
  count: 3,
  value: [
    { createdBy: { uniqueName: "Me@example.com" }, reviewers: [{ vote: 10 }] },
    { createdBy: { uniqueName: "me@example.com" }, reviewers: [{ vote: 0 }] },
    { createdBy: { uniqueName: "other@example.com" }, reviewers: [{ vote: 5 }] },
  ],
};
const base = { organization: "org", project: "proj", branchName: "main", definitionId: 7, key: "pat" };

const parityCase = {
  type: "azuredevops",
  runs: [
    {
      name: "pipeline only",
      widget: { ...base },
      upstream: ({ path }) => (path === "/org/proj/_apis/build/Builds" ? pipeline("succeeded") : undefined),
    },
    {
      name: "with pull requests",
      widget: { ...base, userEmail: "me@example.com", repositoryId: "repo" },
      upstream: ({ path }) =>
        path === "/org/proj/_apis/build/Builds"
          ? pipeline("failed")
          : path === "/org/proj/_apis/git/repositories/repo/pullrequests"
            ? prs
            : undefined,
    },
  ],
};

export default parityCase;

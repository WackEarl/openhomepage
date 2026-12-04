const collections = [{ _count: { links: 5 } }, { _count: { links: 7 } }, {}];
const tags = [{}, {}, {}, {}];

const parityCase = {
  type: "linkwarden",
  runs: [
    {
      name: "response wrapper",
      widget: { url: "http://linkwarden.example", key: "lk" },
      body: { collections: { response: collections }, tags: { response: tags } },
    },
    {
      name: "plain lists",
      widget: { url: "http://linkwarden.example", key: "lk" },
      body: { collections, tags },
    },
    {
      name: "tags in data",
      widget: { url: "http://linkwarden.example", key: "lk" },
      body: { collections: { response: collections }, tags: { data: { tags } } },
    },
  ].map((run) => ({
    ...run,
    upstream: ({ path, headers }) =>
      headers.Authorization === "Bearer lk"
        ? { "/api/v1/collections": run.body.collections, "/api/v1/tags": run.body.tags }[path]
        : undefined,
  })),
};

export default parityCase;

const TOTALS = { shelves: 2, books: 5, chapters: 9, pages: 21 };

const parityCase = {
  type: "bookstack",
  widget: { url: "http://bookstack.example/", tokenId: "id-1", tokenSecret: "secret-1" },
  upstream: ({ path }) => {
    const resource = path.split("/api/")[1];
    return resource in TOTALS ? { data: [{}], total: TOTALS[resource] } : undefined;
  },
};

export default parityCase;

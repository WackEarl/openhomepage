const libraries = {
  libraries: [
    { id: "l1", name: "Books", mediaType: "book", stats: { totalItems: 12, totalDuration: 54000.5 } },
    { id: "l2", name: "More books", mediaType: "book", stats: { totalItems: 3, totalDuration: 7200 } },
    { id: "l3", name: "Podcasts", mediaType: "podcast", stats: { totalItems: 5, totalDuration: 3600 } },
  ],
};

const parityCase = {
  type: "audiobookshelf",
  widget: { url: "http://abs.example", key: "abs-key" },
  upstream: ({ path }) => (path === "/api/libraries" ? libraries : undefined),
};

export default parityCase;

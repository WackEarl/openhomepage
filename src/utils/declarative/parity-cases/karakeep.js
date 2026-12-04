const parityCase = {
  type: "karakeep",
  widget: { url: "http://karakeep.example", key: "kk" },
  upstream: ({ path, headers }) =>
    path === "/api/v1/users/me/stats" && headers.Authorization === "Bearer kk"
      ? { numBookmarks: 120, numFavorites: 5, numArchived: 7, numHighlights: 9, numLists: 3, numTags: 44 }
      : undefined,
};

export default parityCase;

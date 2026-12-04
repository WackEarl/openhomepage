const parityCase = {
  type: "plantit",
  widget: { url: "http://plantit.example", key: "pk" },
  upstream: ({ path, headers }) =>
    path === "/api/stats" && headers.Key === "pk"
      ? { diaryEntryCount: 12, plantCount: 5, imageCount: 1300, botanicalInfoCount: 4 }
      : undefined,
};

export default parityCase;

const parityCase = {
  type: "gatus",
  runs: [
    { name: "without credentials", widget: { url: "http://gatus.example" } },
    { name: "with credentials", widget: { url: "http://gatus.example", username: "u", password: "p" } },
  ],
  upstream: ({ path }) =>
    path === "/api/v1/endpoints/statuses"
      ? [
          { results: [{ success: true }, { success: false }, { success: true }] },
          { results: [{ success: true }, { success: false }] },
          { results: [] },
          { results: [{ success: true }, { success: true }, { success: true }, { success: true }] },
        ]
      : undefined,
};

export default parityCase;

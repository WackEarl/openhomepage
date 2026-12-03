const parityCase = {
  type: "sparkyfitness",
  widget: { url: "http://sparky.example", key: "sk" },
  upstream: ({ path, headers }) =>
    path === "/api/dashboard/stats" && headers["X-API-Key"] === "sk"
      ? { eaten: 1800, burned: 400, remaining: 200, steps: 9500 }
      : undefined,
};

export default parityCase;

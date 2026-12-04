const parityCase = {
  type: "adguard",
  runs: [
    { name: "with credentials", widget: { url: "http://adguard.example", username: "user", password: "pass" } },
    { name: "without credentials", widget: { url: "http://adguard.example" } },
  ],
  upstream: ({ path }) =>
    path === "/control/stats"
      ? {
          num_dns_queries: 1200,
          num_blocked_filtering: 300,
          num_replaced_safebrowsing: 2,
          num_replaced_safesearch: 3,
          num_replaced_parental: 4,
          avg_processing_time: 0.0125,
        }
      : undefined,
};

export default parityCase;

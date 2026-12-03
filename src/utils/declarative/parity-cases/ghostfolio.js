const perf = (percent, netWorth) => ({
  performance: { netPerformancePercentageWithCurrencyEffect: percent, currentNetWorth: netWorth },
});

const parityCase = {
  type: "ghostfolio",
  widget: { url: "http://ghostfolio.example", key: "gk" },
  upstream: ({ path, query }) => {
    if (path === "/api/v1/user") return { settings: { baseCurrency: "EUR" } };
    if (path !== "/api/v2/portfolio/performance") return undefined;
    return { "1d": perf(0.0123, 12345.678), "1y": perf(-0.05, 1), max: perf(0.5, 1) }[query.range];
  },
  normalize: (value) => (typeof value === "string" ? value.replace(/common\.percent\(\+/, "+common.percent(") : value),
  deviations: {
    blocks: {
      "ghostfolio.gross_percent_today": {
        reason:
          "The code widget puts the plus sign in front of the formatted percentage, the definition builds a string that starts with the plus sign and is then formatted. The text on screen is the same, the test compares them as equal.",
      },
    },
    extraRequests:
      "The definition always requests the user info, the code widget only does so when the net_worth field is selected.",
  },
};

export default parityCase;

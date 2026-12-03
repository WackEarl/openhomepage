const parityCase = {
  type: "evcc",
  normalize: (value) =>
    typeof value === "string" ? value.replace(/common\.number\(0; \{"maximumFractionDigits":1\}\)/, "0") : value,
  deviations: {
    blocks: {
      "evcc.pv_power": {
        reason:
          "For a power of 0 or less the code widget prints a plain 0, the definition formats the 0 as a number with one decimal. Both show 0, the test compares them as equal.",
      },
    },
  },
  runs: [
    {
      name: "new api",
      widget: { url: "http://evcc.example" },
      upstream: ({ path }) =>
        path === "/api/state"
          ? { pvPower: 3456, gridPower: -1200, homePower: 800, loadpoints: [{ chargePower: 1500 }, { chargePower: 0 }] }
          : undefined,
    },
    {
      name: "old api",
      widget: { url: "http://evcc.example" },
      upstream: ({ path }) =>
        path === "/api/state"
          ? { result: { pvPower: 0, grid: { power: 2500 }, homePower: 2500, loadpoints: [] } }
          : undefined,
    },
  ],
};

export default parityCase;

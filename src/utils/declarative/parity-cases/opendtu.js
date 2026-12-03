const status = {
  total: { YieldDay: { v: 1234.6, u: "Wh" }, Power: { v: 456.4, u: "W" } },
  inverters: [{ limit_absolute: 600 }, { limit_absolute: 800 }],
};

const stripUnitStyle = (value) =>
  typeof value === "string"
    ? value.replace(/; \{"style":"unit"(,"unit":"percent")?\}/, "").replace(/common\.number\((-?[\d.]+)\)/, "$1")
    : value;

const parityCase = {
  type: "opendtu",
  widget: { url: "http://opendtu.example" },
  upstream: ({ path }) => (path === "/api/livedata/status" ? status : undefined),
  deviations: {
    blocks: {
      "opendtu.yieldDay": {
        normalize: stripUnitStyle,
        reason:
          "The code widget formats the number with the unit style and appends the unit from the data, the definition appends the unit to the rounded number. The test ignores that formatting option.",
      },
      "opendtu.relativePower": {
        normalize: stripUnitStyle,
        reason:
          "The code widget formats the percentage with the percent unit style, the definition shows the rounded number. The test ignores that formatting option.",
      },
      "opendtu.absolutePower": {
        normalize: stripUnitStyle,
        reason:
          "The code widget formats the number with the unit style and appends the unit from the data, the definition appends the unit to the rounded number. The test ignores that formatting option.",
      },
      "opendtu.limit": {
        normalize: stripUnitStyle,
        reason:
          "The code widget formats the number with the unit style and appends W, the definition appends W to the rounded number. The test ignores that formatting option.",
      },
    },
  },
};

export default parityCase;

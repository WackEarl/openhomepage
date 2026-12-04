const lineup = [
  { GuideNumber: "1", HD: 1 },
  { GuideNumber: "2", HD: 0 },
  { GuideNumber: "3", HD: 1 },
];
const status = [
  { VctNumber: "1", VctName: "ARD", SignalStrengthPercent: 90, SignalQualityPercent: 80, SymbolQualityPercent: 100 },
  { VctNumber: null, VctName: null },
  { VctNumber: "3", VctName: "ZDF", SignalStrengthPercent: 70, SignalQualityPercent: 60, SymbolQualityPercent: 100 },
];

const parityCase = {
  type: "hdhomerun",
  runs: [
    { name: "default tuner", widget: { url: "http://hdhr.example" } },
    { name: "tuner 2", widget: { url: "http://hdhr.example", tuner: 2 } },
  ],
  upstream: ({ path }) => ({ "/lineup.json": lineup, "/status.json": status })[path],
};

export default parityCase;

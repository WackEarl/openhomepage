const parityCase = {
  type: "peanut",
  runs: [
    { name: "dotted keys, online", body: { "battery.charge": 100, "ups.load": 12, "ups.status": "OL" } },
    { name: "underscore keys, on battery", body: { battery_charge: 80, ups_load: 30, ups_status: "OB" } },
    { name: "low battery", body: { "battery.charge": 10, "ups.load": 55, "ups.status": "LB" } },
    { name: "other status and missing values", body: { "ups.status": "OL CHRG" } },
  ].map((run) => ({
    ...run,
    widget: { url: "http://peanut.example", key: "ups1" },
    upstream: ({ path }) => (path === "/api/v1/devices/ups1" ? run.body : undefined),
  })),
};

export default parityCase;

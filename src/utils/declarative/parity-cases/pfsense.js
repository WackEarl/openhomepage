const system = { data: { load_avg: [0.42], mem_usage: 0.4567, disk_usage: 0.3, temp_c: 45 } };
const systemV2 = { data: { cpu_load_avg: [1.5], mem_usage: 55.5, disk_usage: 20.25, temp_c: 50 } };
const interfaces = {
  data: [
    { hwif: "igb0", status: "up", ipaddr: "192.0.2.1" },
    { hwif: "igb1", status: "down", ipaddr: "198.51.100.1" },
  ],
};

const parityCase = {
  type: "pfsense",
  normalize: (value) =>
    typeof value === "string"
      ? value
          .replace(/; \{"style":"unit","unit":"celsius"\}/, "")
          .replace(/^common\.number\((-?[\d.]+)\)$/, "$1")
          .replace(/^(common\.percent\()(\d+)\.?0*(\))$/, "$1$2$3")
          .replace(/^(common\.percent\()(\d+\.\d*?[1-9])0+(\))$/, "$1$2$3")
      : value,
  deviations: {
    blocks: {
      "pfsense.temp": {
        reason:
          "The code widget formats the temperature with a celsius unit style, the definition shows the plain number. The test ignores that formatting option.",
      },
      "pfsense.disk": {
        reason:
          "The code widget passes the percentage as a string with two decimals (toFixed), the definition passes a number. Trailing zeros are ignored by the test.",
      },
      "pfsense.memory": {
        reason:
          "The code widget passes the percentage as a string with two decimals (toFixed), the definition passes a number. Trailing zeros are ignored by the test.",
      },
    },
  },
  runs: [
    { name: "version 1", widget: { url: "http://pfsense.example", username: "u", password: "p", wan: "igb0" } },
    {
      name: "version 2",
      widget: { url: "http://pfsense.example", username: "u", password: "p", wan: "igb1", version: 2 },
    },
  ],
  upstream: ({ path }) =>
    ({
      "/api/v1/status/system": system,
      "/api/v2/status/system": systemV2,
      "/api/v1/status/interface": interfaces,
      "/api/v2/status/interfaces": interfaces,
    })[path],
};

export default parityCase;

const parityCase = {
  type: "speedtest",
  runs: [
    { name: "version 1", widget: { url: "http://st.example" } },
    { name: "version 1 with precision", widget: { url: "http://st.example", bitratePrecision: 2 } },
    {
      name: "version 2 with key",
      widget: { url: "http://st.example", version: 2, key: "sk" },
    },
    { name: "negative precision", widget: { url: "http://st.example", version: 2, bitratePrecision: -1 } },
  ],
  upstream: ({ path }) =>
    ({
      "/api/speedtest/latest": { data: { download: 94.5, upload: 11.25, ping: 8.5 } },
      "/api/v1/results/latest": { data: { download: 11812500, upload: 1406250, ping: 9 } },
    })[path],
};

export default parityCase;

const parityCase = {
  type: "netalertx",
  runs: [
    { name: "version 1", widget: { url: "http://na.example", key: "nk" } },
    { name: "version 2", widget: { url: "http://na.example", key: "nk", version: 2 } },
  ],
  upstream: ({ path, query, headers }) => {
    if (headers.Authorization !== "Bearer nk") return undefined;
    if (path === "/php/server/devices.php" && query.action === "getDevicesTotals") return ["12", 7, 0, "2", 1];
    if (path === "/devices/totals") return [20, "9", 0, 4, "3"];
    return undefined;
  },
};

export default parityCase;

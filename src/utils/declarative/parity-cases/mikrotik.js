const parityCase = {
  type: "mikrotik",
  widget: { url: "http://mikrotik.example", username: "admin", password: "pw" },
  upstream: ({ path, query, headers }) => {
    if (headers.Authorization !== `Basic ${Buffer.from("admin:pw").toString("base64")}`) return undefined;
    if (path === "/rest/system/resource") {
      return { uptime: "1w2d3h", "cpu-load": 12, "free-memory": 250, "total-memory": 1000 };
    }
    if (path === "/rest/ip/dhcp-server/lease" && query[".proplist"] === "address") return [{}, {}, {}];
    return undefined;
  },
};

export default parityCase;

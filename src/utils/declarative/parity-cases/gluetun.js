const ip = { public_ip: "203.0.113.9", region: "Hesse", country: "Germany" };

const parityCase = {
  type: "gluetun",
  runs: [
    { name: "version 1", widget: { url: "http://gluetun.example", key: "gk" } },
    { name: "version 2", widget: { url: "http://gluetun.example", key: "gk", version: 2 } },
  ],
  upstream: ({ path }) =>
    path === "/v1/publicip/ip"
      ? ip
      : path === "/v1/openvpn/portforwarded" || path === "/v1/portforward"
        ? { port: 51234 }
        : undefined,
  deviations: {
    extraRequests:
      "The definition always requests the forwarded port, the code widget only does so when the port_forwarded field is selected.",
  },
};

export default parityCase;

const now = Date.now();
const clients = [
  { enabled: true, latestHandshakeAt: new Date(now - 30 * 1000).toISOString() },
  { enabled: true, latestHandshakeAt: new Date(now - 10 * 60 * 1000).toISOString() },
  { enabled: false, latestHandshakeAt: new Date(now - 60 * 1000).toISOString() },
  { enabled: false, latestHandshakeAt: null },
];

const parityCase = {
  type: "wgeasy",
  runs: [
    { name: "version 1 basic", widget: { url: "http://wg.example", username: "u", password: "p" } },
    { name: "version 2 password only", widget: { url: "http://wg.example", password: "pw", version: 2 } },
    { name: "threshold 20", widget: { url: "http://wg.example", username: "u", password: "p", threshold: 20 } },
  ],
  upstream: ({ path }) => (path === "/api/wireguard/client" || path === "/api/client" ? clients : undefined),
};

export default parityCase;

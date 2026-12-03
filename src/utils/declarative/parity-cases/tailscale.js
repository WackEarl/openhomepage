const device = {
  addresses: ["100.64.0.1", "fd7a::1"],
  keyExpiryDisabled: false,
  lastSeen: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  expires: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
  user: "alice",
  hostname: "laptop",
  name: "laptop.example.ts.net",
  clientVersion: "1.70.0",
  os: "linux",
  created: "2026-01-01T00:00:00Z",
  authorized: true,
  isExternal: false,
  updateAvailable: true,
  tags: ["tag:server"],
};

const parityCase = {
  type: "tailscale",
  widget: { url: "http://unused.example", key: "tk", deviceid: "123" },
  upstream: ({ path }) => (path === "/api/v2/device/123" ? device : undefined),
};

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const later = (ms) => new Date(Date.now() + ms).toISOString();
const HOUR = 60 * 60 * 1000;

parityCase.runs = [
  { name: "default", widget: parityCase.widget },
  ...[
    ["seconds", 30.5 * 1000],
    ["minutes", 20.5 * 60 * 1000],
    ["days", 3.5 * 24 * HOUR],
    ["weeks", 20.5 * 24 * HOUR],
    ["years", 800.5 * 24 * HOUR],
    ["now", 1000],
  ].map(([name, ms]) => ({
    name: `last seen ${name}`,
    widget: parityCase.widget,
    upstream: ({ path }) =>
      path === "/api/v2/device/123" ? { ...device, lastSeen: ago(ms), expires: later(ms) } : undefined,
  })),
  {
    name: "key expiry disabled",
    widget: parityCase.widget,
    upstream: ({ path }) => (path === "/api/v2/device/123" ? { ...device, keyExpiryDisabled: true } : undefined),
  },
];

export default parityCase;

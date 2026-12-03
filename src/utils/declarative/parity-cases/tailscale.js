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
  deviations: {
    blocks: {
      "tailscale.last_seen": {
        ignoreValue: true,
        reason:
          'The code widget shows a relative time text such as "3 hours ago" built from translation keys, the definition shows the raw timestamp.',
      },
      "tailscale.expires": {
        ignoreValue: true,
        reason:
          'The code widget shows a relative time text built from translation keys, or "never" when key expiry is disabled, the definition shows the raw timestamp.',
      },
    },
  },
};

export default parityCase;

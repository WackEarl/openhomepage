const tunnel = { success: true, result: { status: "healthy" } };
const connections = {
  success: true,
  result: [{ conns: [{ origin_ip: null }, { origin_ip: "203.0.113.5" }] }, { conns: [] }],
};

const parityCase = {
  type: "cloudflared",
  widget: { accountid: "acc", tunnelid: "tun", key: "cf" },
  upstream: ({ path }) =>
    path === "/client/v4/accounts/acc/cfd_tunnel/tun"
      ? tunnel
      : path === "/client/v4/accounts/acc/cfd_tunnel/tun/connections"
        ? connections
        : undefined,
};

export default parityCase;

const peers = [{ connected: true }, { connected: true, login_expired: true }, { connected: false }, {}];
const users = [{}, { is_service_user: true }, { is_service_user: false }];

const parityCase = {
  type: "netbird",
  runs: [
    { name: "small network", peers, users },
    {
      name: "large network",
      peers: Array.from({ length: 2500 }, (_, index) => ({ connected: index % 2 === 0 })),
      users,
    },
  ].map((run) => ({
    ...run,
    widget: { url: "http://netbird.example", key: "nk" },
    upstream: ({ path, headers }) =>
      headers.Authorization === "Token nk" ? { "/api/peers": run.peers, "/api/users": run.users }[path] : undefined,
  })),
};

export default parityCase;

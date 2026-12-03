const info = {
  ocs: {
    data: {
      nextcloud: {
        system: { cpuload: [1.25], mem_total: 16000000, mem_free: 4000000, freespace: 536870912000 },
        storage: { num_files: 12345 },
        shares: { num_shares: 67 },
      },
      activeUsers: { last24hours: 8 },
    },
  },
};

const parityCase = {
  type: "nextcloud",
  runs: [
    { name: "token", widget: { url: "http://nextcloud.example", key: "nk" } },
    { name: "basic", widget: { url: "http://nextcloud.example", username: "u", password: "p" } },
  ],
  upstream: ({ path }) => (path === "/ocs/v2.php/apps/serverinfo/api/v1/info" ? info : undefined),
};

export default parityCase;

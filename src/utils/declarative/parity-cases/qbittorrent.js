const torrents = [
  { name: "a", progress: 1, dlspeed: 0, upspeed: 2048, state: "uploading", eta: 8640000 },
  { name: "b", progress: 0.5, dlspeed: 1048576, upspeed: 1024, state: "downloading", eta: 600 },
  { name: "c", progress: 0.25, dlspeed: 512, upspeed: 0, state: "stalledDL", eta: 1200 },
];

const parityCase = {
  type: "qbittorrent",
  runs: [
    { name: "blocks", widget: { url: "http://qb.example", key: "qb-key" } },
    {
      name: "with leech progress list",
      widget: { url: "http://qb.example", key: "qb-key", enableLeechProgress: true },
    },
  ],
  upstream: ({ path, headers }) =>
    path === "/api/v2/torrents/info" && headers.Authorization === "Bearer qb-key" ? torrents : undefined,
};

export default parityCase;

const movies = [
  { id: 1, title: "A", monitored: true, hasFile: true, isAvailable: true },
  { id: 2, title: "B", monitored: true, hasFile: false, isAvailable: true },
  { id: 3, title: "C", monitored: true, hasFile: false, isAvailable: false },
  { id: 4, title: "D", monitored: false, hasFile: false, isAvailable: true },
];

const parityCase = {
  type: "radarr",
  runs: [
    { name: "without queue list", widget: { url: "http://radarr.example", key: "rk" } },
    { name: "with queue list", widget: { url: "http://radarr.example", key: "rk", enableQueue: true } },
  ],
  upstream: ({ path }) =>
    ({
      "/api/v3/movie": movies,
      "/api/v3/queue/status": { totalCount: 2 },
      "/api/v3/queue/details": [{ movieId: 2, size: 100, sizeleft: 40, status: "downloading" }],
    })[path],
};

export default parityCase;

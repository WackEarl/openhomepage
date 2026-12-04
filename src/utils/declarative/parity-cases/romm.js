const stats = { PLATFORMS: 4, ROMS: 1500, SAVES: 3, STATES: 0, SCREENSHOTS: 9 };

const parityCase = {
  type: "romm",
  runs: [
    { name: "FILESIZE", widget: { url: "http://romm.example" }, body: { ...stats, FILESIZE: 5000 } },
    {
      name: "TOTAL_FILESIZE_BYTES",
      widget: { url: "http://romm.example", username: "u", password: "p" },
      body: { ...stats, TOTAL_FILESIZE_BYTES: 7000 },
    },
  ].map((run) => ({ ...run, upstream: ({ path }) => (path === "/api/stats" ? run.body : undefined) })),
};

export default parityCase;

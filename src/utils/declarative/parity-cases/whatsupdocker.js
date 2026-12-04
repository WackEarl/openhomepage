const containers = [{ updateAvailable: true }, { updateAvailable: false }, {}, { updateAvailable: true }];

const parityCase = {
  type: "whatsupdocker",
  runs: [
    { name: "api key", widget: { url: "http://wud.example", key: "wk" }, auth: "Bearer wk" },
    {
      name: "user and password",
      widget: { url: "http://wud.example", username: "u", password: "p" },
      auth: `Basic ${Buffer.from("u:p").toString("base64")}`,
    },
  ].map((run) => ({
    ...run,
    upstream: ({ path, headers }) =>
      path === "/api/containers" && headers.Authorization === run.auth ? containers : undefined,
  })),
};

export default parityCase;

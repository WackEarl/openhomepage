const printer = (state) => ({ state: { text: state }, temperature: { tool0: { actual: 210.5 }, bed: { actual: 60 } } });

const parityCase = {
  type: "octoprint",
  runs: [
    {
      name: "printing",
      widget: { url: "http://octo.example", key: "ok" },
      upstream: ({ path }) =>
        path === "/api/printer"
          ? printer("Printing")
          : path === "/api/job"
            ? { progress: { completion: 42.456 } }
            : undefined,
    },
    {
      name: "operational",
      widget: { url: "http://octo.example", key: "ok" },
      upstream: ({ path }) =>
        path === "/api/printer"
          ? printer("Operational")
          : path === "/api/job"
            ? { progress: { completion: 0 } }
            : undefined,
    },
  ],
};

export default parityCase;

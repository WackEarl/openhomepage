const response = (object) => ({ result: { status: object } });

const parityCase = {
  type: "moonraker",
  runs: [
    {
      name: "printing",
      state: "printing",
      info: { current_layer: 12, total_layer: 80 },
      progress: 0.456,
    },
    { name: "printing without layer info", state: "printing", progress: 0.1 },
    { name: "standby", state: "standby", progress: 0 },
    { name: "shutdown", state: "printing", progress: 0.5, webhooks: "shutdown" },
  ].map((run) => ({
    ...run,
    widget: { url: "http://moonraker.example", key: "mk" },
    upstream: ({ path, query, headers }) => {
      if (path !== "/printer/objects/query" || headers["X-API-Key"] !== "mk") return undefined;
      if ("print_stats" in query) return response({ print_stats: { state: run.state, info: run.info } });
      if ("display_status" in query) return response({ display_status: { progress: run.progress } });
      if ("webhooks" in query) return response({ webhooks: { state: run.webhooks ?? "ready" } });
      return undefined;
    },
  })),
};

export default parityCase;

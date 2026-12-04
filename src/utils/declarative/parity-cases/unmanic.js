const parityCase = {
  type: "unmanic",
  widget: { url: "http://unmanic.example" },
  upstream: ({ method, path }) => {
    if (path === "/unmanic/api/v2/workers/status") {
      return { workers_status: [{ idle: false }, { idle: true }, { idle: false }] };
    }
    if (method === "POST" && path === "/unmanic/api/v2/pending/tasks") return { recordsTotal: 7 };
    return undefined;
  },
};

export default parityCase;

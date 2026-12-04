const parityCase = {
  type: "argocd",
  widget: { url: "http://argocd.example", key: "tok" },
  upstream: ({ path }) =>
    path === "/api/v1/applications"
      ? {
          items: [
            { status: { sync: { status: "Synced" }, health: { status: "Healthy" } } },
            { status: { sync: { status: "OutOfSync" }, health: { status: "Degraded" } } },
            { status: { sync: { status: "Synced" }, health: { status: "Progressing" } } },
            { status: { sync: { status: "OutOfSync" }, health: { status: "Missing" } } },
            { status: { sync: { status: "Synced" }, health: { status: "Suspended" } } },
            { status: {} },
          ],
        }
      : undefined,
};

export default parityCase;

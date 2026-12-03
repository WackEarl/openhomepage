const stats = { dashboards: 12, datasources: 3, alerts: 4 };
const legacy = [{ state: "alerting" }, { state: "ok" }, { state: "alerting" }];
const grafanaAlerts = [{}, {}, {}, {}];
const alertmanager = [{}, {}];

const parityCase = {
  type: "grafana",
  runs: [
    { name: "version 1", widget: { url: "http://grafana.example", username: "u", password: "p" } },
    {
      name: "version 1 empty legacy alerts",
      widget: { url: "http://grafana.example" },
      upstream: ({ path }) =>
        path === "/api/admin/stats"
          ? stats
          : path === "/api/alerts"
            ? []
            : path === "/api/alertmanager/grafana/api/v2/alerts"
              ? grafanaAlerts
              : undefined,
    },
    { name: "version 2 grafana alerts", widget: { url: "http://grafana.example", version: 2 } },
    { name: "version 2 alertmanager", widget: { url: "http://grafana.example", version: 2, alerts: "alertmanager" } },
  ],
  upstream: ({ path }) =>
    ({
      "/api/admin/stats": stats,
      "/api/alerts": legacy,
      "/api/alertmanager/grafana/api/v2/alerts": grafanaAlerts,
      "/api/alertmanager/alertmanager/api/v2/alerts": alertmanager,
    })[path],
};

export default parityCase;

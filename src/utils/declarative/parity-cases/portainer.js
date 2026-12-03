const DOCKER_FIELDS = ["running", "stopped", "total"];
const KUBERNETES_FIELDS = ["applications", "services", "namespaces"];

const parityCase = {
  type: "portainer",
  runs: [
    { name: "docker", widget: { url: "http://portainer.example", key: "pk", env: 3 }, fields: DOCKER_FIELDS },
    {
      name: "kubernetes",
      widget: { url: "http://portainer.example", key: "pk", env: 3, kubernetes: true },
      fields: KUBERNETES_FIELDS,
    },
  ],
  upstream: ({ path, query, headers }) => {
    if (headers["X-API-Key"] !== "pk") return undefined;
    if (path === "/api/endpoints/3/docker/containers/json" && query.all === "1") {
      return [{ State: "running" }, { State: "running" }, { State: "exited" }, { State: "created" }];
    }
    return {
      "/api/kubernetes/3/applications/count": 12,
      "/api/kubernetes/3/services/count": 7,
      "/api/kubernetes/3/namespaces/count": 0,
    }[path];
  },
};

export default parityCase;

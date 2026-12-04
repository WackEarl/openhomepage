import { reply } from "../parity-helpers";

const parityCase = {
  type: "gitea",
  widget: { url: "http://gitea.example", key: "gk" },
  upstream: ({ path, query }) => {
    const counts = {
      "/api/v1/notifications": 3,
      "/api/v1/repos/issues/search": query.type === "pulls" ? 5 : 4,
      "/api/v1/repos/search": 6,
    };
    return path in counts ? reply([], { headers: { "x-total-count": String(counts[path]) } }) : undefined;
  },
};

export default parityCase;

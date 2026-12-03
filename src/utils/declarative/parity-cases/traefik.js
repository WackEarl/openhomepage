const parityCase = {
  type: "traefik",
  widget: { url: "http://traefik.example", username: "u", password: "p" },
  upstream: ({ path, headers }) =>
    path === "/api/overview" && headers.Authorization === `Basic ${Buffer.from("u:p").toString("base64")}`
      ? { http: { routers: { total: 12 }, services: { total: 9 }, middlewares: { total: 4 } } }
      : undefined,
};

export default parityCase;

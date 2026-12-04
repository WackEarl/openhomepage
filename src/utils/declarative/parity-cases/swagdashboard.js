const parityCase = {
  type: "swagdashboard",
  widget: { url: "http://swag.example" },
  upstream: ({ path, query }) =>
    path === "/" && query.stats === "true" ? { proxied: 8, auth: 3, outdated: 1, banned: 12 } : undefined,
};

export default parityCase;

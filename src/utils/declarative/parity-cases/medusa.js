const parityCase = {
  type: "medusa",
  widget: { url: "http://medusa.example", key: "mk" },
  upstream: ({ path, query }) => {
    if (path !== "/api/v1/mk/") return undefined;
    if (query.cmd === "shows.stats") return { data: { ep_snatched: 3, shows_active: 41 } };
    if (query.cmd === "future") return { data: { later: [{}], missed: [{}, {}], soon: [], today: [{}, {}, {}] } };
    return undefined;
  },
};

export default parityCase;

const parityCase = {
  type: "mastodon",
  widget: { url: "http://mastodon.example" },
  upstream: ({ path }) =>
    path === "/api/v1/instance" ? { stats: { user_count: 100, status_count: 2000, domain_count: 300 } } : undefined,
};

export default parityCase;

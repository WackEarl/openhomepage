const parityCase = {
  type: "dispatcharr",
  widget: { url: "http://dispatcharr.example", username: "u", password: "p" },
  upstream: ({ path }) => {
    if (path === "/api/accounts/token/") return { access: "tok" };
    if (path === "/api/channels/channels/") return [{}, {}, {}];
    if (path === "/proxy/ts/status") return { count: 2 };
    return undefined;
  },
};

export default parityCase;

const parityCase = {
  type: "checkmk",
  widget: { url: "http://checkmk.example", site: "mysite", username: "automation", password: "secret" },
  upstream: ({ path, query }) => {
    if (query.columns !== "state") return undefined;
    if (path === "/mysite/check_mk/api/1.0/domain-types/service/collections/all") return { value: [{}, {}, {}] };
    if (path === "/mysite/check_mk/api/1.0/domain-types/host/collections/all") return { value: [{}] };
    return undefined;
  },
};

export default parityCase;

const parityCase = {
  type: "gotify",
  widget: { url: "http://gotify.example", key: "gk" },
  upstream: ({ path, headers }) => {
    if (headers["X-gotify-Key"] !== "gk") return undefined;
    return { "/application": [{}, {}], "/client": [{}, {}, {}], "/message": { messages: [{}, {}, {}, {}] } }[path];
  },
};

export default parityCase;

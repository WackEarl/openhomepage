const parityCase = {
  type: "mailcow",
  widget: { url: "http://mailcow.example", key: "mk" },
  upstream: ({ path, headers }) =>
    path === "/api/v1/get/domain/all" && headers["X-API-Key"] === "mk"
      ? [
          { mboxes_in_domain: "3", msgs_total: "1200", bytes_total: "123456" },
          { mboxes_in_domain: 4, msgs_total: 30, bytes_total: 1000 },
        ]
      : undefined,
};

export default parityCase;

const node = (servers) => ({ attributes: { relationships: { servers: { data: servers } } } });

const parityCase = {
  type: "pterodactyl",
  widget: { url: "http://ptero.example", key: "pk" },
  upstream: ({ path, query, headers }) =>
    path === "/api/application/nodes" && query.include === "servers" && headers.Authorization === "Bearer pk"
      ? { data: [node([{}, {}, {}]), node([]), { attributes: {} }, node([{}])] }
      : undefined,
};

export default parityCase;

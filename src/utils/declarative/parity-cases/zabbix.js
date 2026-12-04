const triggers = ["0", "1", "1", "2", "3", "3", "3", "4", "5", "5", "2"].map((priority) => ({ priority }));

const parityCase = {
  type: "zabbix",
  widget: { url: "http://zabbix.example", key: "zk" },
  upstream: ({ method, path, body, headers }) =>
    method === "POST" &&
    path === "/api_jsonrpc.php" &&
    body?.method === "trigger.get" &&
    headers.Authorization === "Bearer zk"
      ? { jsonrpc: "2.0", id: body.id, result: triggers }
      : undefined,
};

export default parityCase;

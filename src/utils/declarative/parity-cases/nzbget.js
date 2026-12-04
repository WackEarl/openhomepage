const parityCase = {
  type: "nzbget",
  widget: { url: "http://nzbget.example", username: "u", password: "p" },
  upstream: ({ method, path, body }) =>
    method === "POST" && path === "/jsonrpc" && body.method === "status"
      ? { jsonrpc: "2.0", id: body.id, result: { DownloadRate: 5242880, RemainingSizeMB: 100, DownloadedSizeMB: 2048 } }
      : undefined,
};

export default parityCase;

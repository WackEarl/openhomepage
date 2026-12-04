const parityCase = {
  type: "npm",
  widget: { url: "http://npm.example", username: "admin@example.com", password: "pw" },
  upstream: ({ method, path, body, headers }) => {
    if (method === "POST" && path === "/api/tokens") {
      return body.identity === "admin@example.com" && body.secret === "pw"
        ? { token: "tok", expires: new Date(Date.now() + 86_400_000).toISOString() }
        : undefined;
    }
    if (path === "/api/nginx/proxy-hosts" && headers.Authorization === "Bearer tok") {
      return [{ enabled: true }, { enabled: 1 }, { enabled: false }, { enabled: 0 }, {}];
    }
    return undefined;
  },
};

export default parityCase;

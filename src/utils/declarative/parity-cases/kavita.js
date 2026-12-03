const parityCase = {
  type: "kavita",
  runs: [
    { name: "user and password", widget: { url: "http://kavita.example", username: "u", password: "p" } },
    { name: "api key", widget: { url: "http://kavita.example", key: "kk" } },
  ],
  upstream: ({ method, path, body, headers }) => {
    if (method === "POST" && path === "/api/Account/login") {
      const ok =
        (body.username === "u" && body.password === "p" && body.apiKey === "") ||
        (body.username === "" && body.password === "" && body.apiKey === "kk");
      return ok ? { token: "jwt" } : undefined;
    }
    if (path === "/api/Stats/server/stats" && headers.Authorization === "Bearer jwt") {
      return { seriesCount: 120, totalFiles: 4500 };
    }
    return undefined;
  },
};

export default parityCase;

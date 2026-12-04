const parityCase = {
  type: "photoprism",
  runs: [
    { name: "user and password", widget: { url: "http://pp.example", username: "u", password: "p" } },
    { name: "access token", widget: { url: "http://pp.example", key: "tok" } },
  ],
  upstream: ({ method, path, body, headers }) => {
    if (method !== "POST" || path !== "/api/v1/session") return undefined;
    const config = { count: { albums: 4, photos: 1200, videos: 0, people: 7 } };
    if (body?.username === "u" && body?.password === "p") return { config };
    if (body?.authToken === "tok" && headers.Authorization === "Bearer tok") return { config };
    return undefined;
  },
};

export default parityCase;

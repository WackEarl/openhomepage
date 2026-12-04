const parityCase = {
  type: "booklore",
  widget: { url: "http://booklore.example", username: "u", password: "p" },
  upstream: ({ method, path, body, headers }) => {
    if (method === "POST" && path === "/api/v1/auth/login") {
      return body.username === "u" && body.password === "p" ? { accessToken: "jwt" } : undefined;
    }
    if (headers.Authorization !== "Bearer jwt") return undefined;
    return {
      "/api/v1/libraries": [{}, {}],
      "/api/v1/books": [
        { readStatus: "reading" },
        { readStatus: "READING" },
        { readStatus: "READ" },
        { readStatus: "read" },
        { readStatus: "UNREAD" },
        {},
      ],
    }[path];
  },
};

export default parityCase;

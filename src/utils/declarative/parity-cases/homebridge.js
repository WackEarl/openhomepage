const parityCase = {
  type: "homebridge",
  widget: { url: "http://homebridge.example", username: "admin", password: "pw" },
  deviations: {
    blocks: {
      "homebridge.child_bridges": {
        reason:
          "The built-in widget renders the translation homebridge.child_bridges_status with ok and total. The definition builds the same text ok/total directly, because the engine cannot pass values into a translation. Both show the same on screen.",
        normalize: (value) => {
          const match = /\{"ok":(\d+),"total":(\d+)\}/.exec(String(value).replace(/ /g, ""));
          return match ? `${match[1]}/${match[2]}` : value;
        },
      },
    },
  },
  upstream: ({ method, path, body, headers }) => {
    if (method === "POST" && path === "/api/auth/login") {
      return body.username === "admin" && body.password === "pw"
        ? { access_token: "hb-token", expires_in: 28800 }
        : { status: 401, body: {} };
    }
    if (headers.Authorization !== "Bearer hb-token") return { status: 401, body: {} };
    if (path === "/api/status/homebridge") return { status: "ok" };
    if (path === "/api/status/homebridge-version") return { updateAvailable: false };
    if (path === "/api/status/homebridge/child-bridges") return [{ status: "ok" }, { status: "down" }];
    if (path === "/api/plugins") return [{ updateAvailable: true }, { updateAvailable: false }];
    return undefined;
  },
};

export default parityCase;

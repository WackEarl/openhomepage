const parityCase = {
  type: "sabnzbd",
  widget: { url: "http://sabnzbd.example", key: "sk" },
  upstream: ({ path }) =>
    path === "/api/" ? { queue: { speed: "2.5 M", noofslots: 4, timeleft: "0:12:34" } } : undefined,
};

export default parityCase;

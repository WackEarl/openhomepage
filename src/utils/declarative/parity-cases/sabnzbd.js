const parityCase = {
  type: "sabnzbd",
  widget: { url: "http://sabnzbd.example", key: "sk" },
  upstream: ({ path }) =>
    path === "/api/" ? { queue: { speed: "2.5 M", noofslots: 4, timeleft: "0:12:34" } } : undefined,
  deviations: {
    blocks: {
      "sabnzbd.rate": {
        ignoreValue: true,
        reason:
          'The code widget parses the speed text ("2.5 M") into bytes per second and formats it as a byte rate, the definition shows the speed text as returned by the service.',
      },
    },
  },
};

export default parityCase;

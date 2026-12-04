const parityCase = {
  type: "develancacheui",
  widget: { url: "http://lancache.example" },
  upstream: ({ path }) =>
    path === "/DownloadStats/GetTotalDownloadStats"
      ? { totalCacheHitBytes: 123456789, totalCacheMissBytes: 4567 }
      : undefined,
};

export default parityCase;

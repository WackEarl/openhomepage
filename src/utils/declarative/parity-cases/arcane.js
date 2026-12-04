const data = {
  containers: { runningContainers: 5, stoppedContainers: 2, totalContainers: 7 },
  images: { totalImages: 20, imagesInuse: 9, imagesUnused: 11 },
  updates: { imagesWithUpdates: 3 },
};

const parityCase = {
  type: "arcane",
  runs: [
    { name: "version 1", widget: { url: "http://arcane.example", key: "k", env: "0" } },
    { name: "version 2", widget: { url: "http://arcane.example", key: "k", env: "0", version: 2 } },
  ],
  upstream: ({ path }) =>
    ({
      "/api/environments/0/containers/counts": { data: data.containers },
      "/api/environments/0/images/counts": { data: data.images },
      "/api/environments/0/image-updates/summary": { data: data.updates },
      "/api/agents/0/containers/counts": { data: { ...data.containers, runningContainers: 6 } },
      "/api/agents/0/images/counts": { data: { ...data.images, totalImages: 21 } },
      "/api/agents/0/images/updates/summary": { data: { imagesWithUpdates: 4 } },
    })[path],
};

export default parityCase;

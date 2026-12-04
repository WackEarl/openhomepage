const V1_FIELDS = ["queue", "processing", "processed", "time"];
const V2_FIELDS = ["queue", "processing", "processed", "failed"];

const parityCase = {
  type: "fileflows",
  runs: [
    { name: "version 1 with key", widget: { url: "http://ff.example", key: "k" }, fields: V1_FIELDS },
    { name: "version 1 without key", widget: { url: "http://ff.example" }, fields: V1_FIELDS, v1: { time: "" } },
    { name: "version 2", widget: { url: "http://ff.example", key: "k", version: 2 }, fields: V2_FIELDS },
  ].map((run) => ({
    ...run,
    upstream: ({ path }) =>
      ({
        "/api/status": { queue: 3, processing: 1, processed: 100, time: "1:20", ...run.v1 },
        "/webhook/fenrus": { Unprocessed: 4, Processing: 2, Processed: 101, Failed: 5 },
      })[path],
  })),
};

export default parityCase;

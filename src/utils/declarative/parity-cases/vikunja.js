const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const tasks = [
  { id: 1, due_date: new Date(now - 2 * DAY).toISOString(), percent_done: 0 },
  { id: 2, due_date: new Date(now + 3 * DAY).toISOString(), percent_done: 0.5 },
  { id: 3, due_date: new Date(now + 20 * DAY).toISOString(), percent_done: 0 },
  { id: 4, due_date: "0001-01-01T00:00:00Z", percent_done: 0.3 },
];

const parityCase = {
  type: "vikunja",
  runs: [
    { name: "version 1", widget: { url: "http://vikunja.example", key: "vk" } },
    { name: "version 2", widget: { url: "http://vikunja.example", key: "vk", version: 2 } },
  ],
  upstream: ({ path, query }) => {
    if (path === "/api/v1/projects") return [{ id: 1 }, { id: 2 }, { id: -1 }];
    if (path === "/api/v1/tasks/all" || path === "/api/v1/tasks") return tasks;
    return undefined;
  },
};

export default parityCase;

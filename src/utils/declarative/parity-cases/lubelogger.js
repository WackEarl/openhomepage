const vehicles = [
  {
    vehicleData: { id: 1, year: 2018, model: "Golf" },
    serviceRecordCount: 3,
    veryUrgentReminderCount: 1,
    urgentReminderCount: 0,
    notUrgentReminderCount: 2,
    nextReminder: { dueDate: "2026-12-24T00:00:00" },
  },
  {
    vehicleData: { id: 2, year: 2020, model: "Polo" },
    serviceRecordCount: 1,
    veryUrgentReminderCount: 0,
    urgentReminderCount: 1,
    notUrgentReminderCount: 0,
    nextReminder: null,
  },
];

const parityCase = {
  type: "lubelogger",
  normalize: (value) => (typeof value === "string" ? value.replace('; {"dateStyle":"long"}', "") : value),
  deviations: {
    blocks: {
      "lubelogger.nextReminder": {
        reason:
          "The code widget formats the date without a date style, the definition uses the default long date style. The test ignores that option.",
      },
    },
  },
  runs: [
    { name: "all vehicles", widget: { url: "http://lube.example", username: "u", password: "p" } },
    { name: "one vehicle", widget: { url: "http://lube.example", username: "u", password: "p", vehicleID: 1 } },
    {
      name: "vehicle without reminder",
      widget: { url: "http://lube.example", username: "u", password: "p", vehicleID: 2 },
    },
  ],
  upstream: ({ path }) => (path === "/api/vehicle/info" ? vehicles : undefined),
};

export default parityCase;

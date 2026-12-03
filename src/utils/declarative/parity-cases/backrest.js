const parityCase = {
  type: "backrest",
  runs: [
    { name: "with credentials", widget: { url: "http://backrest.example", username: "u", password: "p" } },
    { name: "without credentials", widget: { url: "http://backrest.example" } },
  ],
  upstream: ({ method, path }) =>
    method === "POST" && path === "/v1.Backrest/GetSummaryDashboard"
      ? {
          planSummaries: [
            {
              backupsSuccessLast30days: "10",
              backupsFailed30days: 1,
              bytesAddedLast30days: 1000,
              recentBackups: { status: ["STATUS_SUCCESS"] },
            },
            {
              backupsSuccessLast30days: 5,
              backupsFailed30days: "x",
              bytesAddedLast30days: 500,
              recentBackups: { status: ["STATUS_ERROR", "STATUS_SUCCESS"] },
            },
            {
              backupsSuccessLast30days: 2,
              backupsFailed30days: 3,
              bytesAddedLast30days: 250,
              recentBackups: { status: ["STATUS_WARNING"] },
            },
            { backupsSuccessLast30days: 0 },
          ],
        }
      : undefined,
};

export default parityCase;

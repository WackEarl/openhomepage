const parityCase = {
  type: "bookorbit",
  widget: { url: "http://bookorbit.example", username: "u", password: "p" },
  upstream: ({ path }) => {
    if (path === "/api/v1/auth/login") return { accessToken: "tok" };
    if (path === "/api/v1/statistics/summary")
      return { totalBooks: 321, totalAuthors: 45, totalSeries: 12, totalStorageBytes: 5368709120 };
    if (path === "/api/v1/user-statistics/summary") return { inProgressBooks: 3, completedBooks: 40 };
    return undefined;
  },
};

export default parityCase;

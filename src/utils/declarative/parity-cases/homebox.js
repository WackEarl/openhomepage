const statistics = {
  totalItems: 120,
  totalLocations: 8,
  totalTags: 14,
  totalUsers: 2,
  totalWithWarranty: 5,
  totalItemPrice: 4321.5,
};

const parityCase = {
  type: "homebox",
  widget: { url: "http://homebox.example", key: "hb_key" },
  deviations: {
    blocks: {
      "homebox.totalValue": {
        reason:
          "The built-in widget formats totalValue as a currency with the currency code from /api/v1/groups. The engine cannot take a currency from a response, so the definition shows the plain number (with its decimals).",
        // Drop only the currency options so a wrong number still fails the comparison.
        normalize: (value) => String(value).replace(/; \{(?=[^}]*"style":"currency")[^}]*\}/, ""),
      },
    },
  },
  upstream: ({ path, headers }) => {
    if (headers.Authorization !== "Bearer hb_key") return { status: 401, body: {} };
    if (path === "/api/v1/groups/statistics") return statistics;
    if (path === "/api/v1/groups") return { currency: "EUR" };
    return undefined;
  },
};

export default parityCase;

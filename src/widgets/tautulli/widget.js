import tautulliProxyHandler from "./proxy";

const widget = {
  api: "{url}/api/v2?cmd={endpoint}",
  proxyHandler: tautulliProxyHandler,

  mappings: {
    get_activity: {
      endpoint: "get_activity",
    },
  },
};

export default widget;

// Helpers for the parity cases in parity-cases/*.js. Each case describes a fake service. The parity
// test runs the built-in code widget and its YAML definition against that same service and compares
// the HTTP requests they send and the blocks they render.

const REPLY = Symbol("parity-reply");

// An upstream response with a status or headers. A plain return value is a 200 JSON response.
export function reply(body, { status = 200, headers = {} } = {}) {
  return { [REPLY]: true, body, status, headers };
}

export function isReply(value) {
  return Boolean(value && value[REPLY]);
}

// Fills "{option}" placeholders from the service's widget options. Values are encoded for the
// place they end up in, so an option can never change the request target or inject headers.

const PLACEHOLDER = /\{([A-Za-z_][\w]*)\}/g;

export class TemplateError extends Error {}

export function templateOptions(template) {
  return Array.from(String(template).matchAll(PLACEHOLDER), (match) => match[1]);
}

function lookup(options, name) {
  const value = options?.[name];
  if (value === undefined || value === null || value === "") {
    // Never include the value itself, only the option name.
    throw new TemplateError(`missing widget option "${name}"`);
  }
  if (typeof value === "object") throw new TemplateError(`widget option "${name}" must be a scalar`);
  return String(value);
}

export function fillTemplate(template, options, encode = (value) => value) {
  return String(template).replace(PLACEHOLDER, (_, name) => encode(lookup(options, name)));
}

export function fillPath(template, options) {
  return fillTemplate(template, options, encodeURIComponent);
}

export function fillHeaderValue(template, options) {
  const value = fillTemplate(template, options);
  if (/[\r\n]/.test(value)) throw new TemplateError("header values must not contain line breaks");
  return value;
}

// Fills string leaves of a JSON body structurally (no string concatenation of JSON).
export function fillBody(body, options) {
  if (typeof body === "string") return fillTemplate(body, options);
  if (Array.isArray(body)) return body.map((item) => fillBody(item, options));
  if (body && typeof body === "object") {
    return Object.fromEntries(Object.entries(body).map(([key, value]) => [key, fillBody(value, options)]));
  }
  return body;
}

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

// A path segment of "." or ".." would be resolved by the URL parser and leave the intended path.
function encodePathSegment(value) {
  if (value === "." || value === "..") throw new TemplateError("widget options must not be used as a dot path segment");
  return encodeURIComponent(value);
}

export function fillPath(template, options) {
  return fillTemplate(template, options, encodePathSegment);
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

function isBlank(value) {
  return value === undefined || value === null || value === "";
}

// Merges the declared option defaults into the widget options and checks "values". The result is
// used for every template and condition of one evaluation.
export function resolveOptions(declared, widgetOptions) {
  const resolved = { ...widgetOptions };
  Object.entries(declared ?? {}).forEach(([name, spec]) => {
    if (isBlank(resolved[name]) && spec.default !== undefined) resolved[name] = spec.default;
    if (spec.values && !isBlank(resolved[name]) && !spec.values.map(String).includes(String(resolved[name]))) {
      throw new TemplateError(`widget option "${name}" must be one of: ${spec.values.join(", ")}`);
    }
  });
  return resolved;
}

// A "when" condition maps option names to an expected value: a value compares as text, true means
// the option is set and false means it is not set. All entries must match.
export function matchesWhen(when, options) {
  if (!when) return true;
  return Object.entries(when).every(([name, expected]) => {
    const actual = options?.[name];
    if (expected === true) return !isBlank(actual);
    if (expected === false) return isBlank(actual);
    return !isBlank(actual) && String(actual) === String(expected);
  });
}

// A deliberately small JSONPath subset for declarative widgets:
//   $                 the whole document
//   $.a.b             object keys (letters, digits, _, $, -)
//   $["a b"] / $['a'] quoted keys
//   $.items[0]        array index, negative counts from the end ($.items[-1])
//   $.items.length    length of an array or string
// No wildcards, filters, recursion or expressions. Prototype keys are rejected.

const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const IDENTIFIER = /^[A-Za-z_$][\w$-]*/;

export class JsonPathError extends Error {}

export function parseJsonPath(path) {
  if (typeof path !== "string" || !path.startsWith("$")) {
    throw new JsonPathError(`path must start with "$": ${JSON.stringify(path)}`);
  }

  const segments = [];
  let rest = path.slice(1);
  while (rest.length > 0) {
    if (rest.startsWith(".")) {
      const match = rest.slice(1).match(IDENTIFIER);
      if (!match) throw new JsonPathError(`invalid key in path ${JSON.stringify(path)}`);
      segments.push(match[0]);
      rest = rest.slice(1 + match[0].length);
    } else if (rest.startsWith("[")) {
      const close = rest.indexOf("]");
      if (close === -1) throw new JsonPathError(`unclosed "[" in path ${JSON.stringify(path)}`);
      const inner = rest.slice(1, close).trim();
      const quoted = inner.match(/^(["'])(.*)\1$/);
      if (quoted) {
        segments.push(quoted[2]);
      } else if (/^-?\d+$/.test(inner)) {
        segments.push(Number.parseInt(inner, 10));
      } else if (/^\{[A-Za-z_]\w*\}$/.test(inner)) {
        // "[{option}]" is an array index taken from a widget option, for widgets that pick a list entry by option.
        segments.push({ option: inner.slice(1, -1) });
      } else {
        throw new JsonPathError(`unsupported selector [${inner}] in path ${JSON.stringify(path)}`);
      }
      rest = rest.slice(close + 1);
    } else {
      throw new JsonPathError(`unexpected "${rest[0]}" in path ${JSON.stringify(path)}`);
    }
  }

  segments.forEach((segment) => {
    if (typeof segment === "string" && FORBIDDEN_KEYS.has(segment)) {
      throw new JsonPathError(`key "${segment}" is not allowed in path ${JSON.stringify(path)}`);
    }
  });

  return segments;
}

function optionIndex(segment, options) {
  const index = Number(options?.[segment.option] ?? 0);
  return Number.isInteger(index) ? index : null;
}

export function evaluateJsonPath(segments, data, options) {
  let value = data;
  for (let segment of segments) {
    if (value === null || value === undefined) return null;
    if (typeof segment === "object") {
      segment = optionIndex(segment, options);
      if (segment === null) return null;
    }

    if (typeof segment === "number") {
      if (!Array.isArray(value)) return null;
      const index = segment < 0 ? value.length + segment : segment;
      value = value[index];
    } else if (segment === "length" && (Array.isArray(value) || typeof value === "string")) {
      value = value.length;
    } else if (typeof value === "object" && !Array.isArray(value) && Object.hasOwn(value, segment)) {
      value = value[segment];
    } else {
      return null;
    }
  }

  return value === undefined ? null : value;
}

export default function getJsonPath(path, data) {
  return evaluateJsonPath(parseJsonPath(path), data);
}

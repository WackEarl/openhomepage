// A small expression language for declarative widget fields. It covers what the built-in widgets
// compute in their React components: counting and summing lists, simple arithmetic and fallbacks.
// There is no eval and no property access except through JSON paths.
//
//   $.items.length / $.total * 100          paths use the JSONPath subset, "$" is the field's source
//   $systems.totalItems                     "$name" reads another request by its name
//   count($.items, @.status == "up")        "@" is the current list item inside function arguments
//   sum($.items, @.size)                    also: sum(list), sum(list, expr, filter), avg, min, max
//   $.used + " / " + $.total                "+" joins as soon as one side is a string
//   round($.cpu * 100, 1)   coalesce($.a, $.b)   if($.n > 0, $.a / $.n, 0)   number("12")
//   lower(@.email) == lower({userEmail})    "{name}" is a widget option, null when it is not set
//
// Operators: + - * / %  == != < <= > >=  && || !  and parentheses. A missing value (null) makes a
// calculation null, division by zero too, and a null field is shown as "-".

import { evaluateJsonPath, parseJsonPath } from "./jsonpath";

export class ExpressionError extends Error {}

const MAX_LENGTH = 500;
const MAX_DEPTH = 20;
const OPERATORS = ["==", "!=", "<=", ">=", "&&", "||", "+", "-", "*", "/", "%", "<", ">", "!", "(", ")", ","];
const IDENTIFIER = /^[A-Za-z_$][\w$]*/;
const FUNCTIONS = {
  count: { min: 1, max: 2 },
  sum: { min: 1, max: 3 },
  avg: { min: 1, max: 3 },
  min: { min: 1, max: 3 },
  max: { min: 1, max: 3 },
  round: { min: 1, max: 2 },
  coalesce: { min: 1, max: 8 },
  if: { min: 3, max: 3 },
  number: { min: 1, max: 1 },
  lower: { min: 1, max: 1 },
  upper: { min: 1, max: 1 },
  now: { min: 0, max: 0 },
  timestamp: { min: 1, max: 1 },
  contains: { min: 2, max: 2 },
  pick: { min: 3, max: 3 },
  header: { min: 2, max: 2 },
  collect: { min: 2, max: 2 },
  capitalize: { min: 1, max: 1 },
  join: { min: 2, max: 2 },
  unitBytes: { min: 1, max: 1 },
};
// Functions whose arguments after the first are evaluated once per list item ("@" is the item).
const ITEM_ARGUMENTS = {
  count: [1],
  sum: [1, 2],
  avg: [1, 2],
  min: [1, 2],
  max: [1, 2],
  pick: [1, 2],
  collect: [1],
};

// Reads a JSON path like "$.a[0]["b c"]" starting at `start`; the path may begin with "$name" or "@".
function readPath(text, start) {
  let index = start + 1;
  let source = null;
  if (text[start] === "$") {
    const named = text.slice(index).match(/^[A-Za-z]\w*/);
    if (named) {
      source = named[0];
      index += source.length;
    }
  }
  const pathStart = index;
  while (index < text.length) {
    if (text[index] === ".") {
      const match = text.slice(index + 1).match(IDENTIFIER);
      if (!match)
        throw new ExpressionError(`invalid path in expression: ${JSON.stringify(text.slice(start, index + 1))}`);
      index += 1 + match[0].length;
    } else if (text[index] === "[") {
      const quote = /^\[\s*(["'])/.exec(text.slice(index));
      let close;
      if (quote) {
        const end = text.indexOf(quote[1], index + quote[0].length);
        if (end === -1) throw new ExpressionError("unclosed quote in path");
        close = text.indexOf("]", end);
      } else {
        close = text.indexOf("]", index);
      }
      if (close === -1) throw new ExpressionError('unclosed "[" in path');
      index = close + 1;
    } else {
      break;
    }
  }
  const raw = `$${text.slice(pathStart, index)}`;
  let segments;
  try {
    segments = parseJsonPath(raw);
  } catch (error) {
    throw new ExpressionError(error.message);
  }
  return { token: { type: "path", item: text[start] === "@", source, segments }, end: index };
}

function tokenize(text) {
  const tokens = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (/\s/.test(char)) {
      index += 1;
    } else if (char === "$" || char === "@") {
      const { token, end } = readPath(text, index);
      tokens.push(token);
      index = end;
    } else if (char === "{") {
      const match = text.slice(index).match(/^\{([A-Za-z_]\w*)\}/);
      if (!match) throw new ExpressionError('expected a widget option name like "{name}" in expression');
      tokens.push({ type: "option", name: match[1] });
      index += match[0].length;
    } else if (/\d/.test(char) || (char === "." && /\d/.test(text[index + 1] ?? ""))) {
      const match = text.slice(index).match(/^(\d+\.?\d*|\.\d+)/);
      tokens.push({ type: "number", value: Number(match[0]) });
      index += match[0].length;
    } else if (char === '"' || char === "'") {
      let value = "";
      let cursor = index + 1;
      while (cursor < text.length && text[cursor] !== char) {
        if (text[cursor] === "\\" && cursor + 1 < text.length) cursor += 1;
        value += text[cursor];
        cursor += 1;
      }
      if (cursor >= text.length) throw new ExpressionError("unclosed string in expression");
      tokens.push({ type: "string", value });
      index = cursor + 1;
    } else if (/[A-Za-z_]/.test(char)) {
      const match = text.slice(index).match(/^[A-Za-z_]\w*/);
      tokens.push({ type: "name", value: match[0] });
      index += match[0].length;
    } else {
      const operator = OPERATORS.find((candidate) => text.startsWith(candidate, index));
      if (!operator) throw new ExpressionError(`unexpected "${char}" in expression`);
      tokens.push({ type: "operator", value: operator });
      index += operator.length;
    }
  }
  return tokens;
}

const BINARY_LEVELS = [["||"], ["&&"], ["==", "!="], ["<", "<=", ">", ">="], ["+", "-"], ["*", "/", "%"]];

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.position = 0;
    this.itemDepth = 0;
    this.sources = new Set();
    this.usesDefaultSource = false;
  }

  peek() {
    return this.tokens[this.position];
  }

  isOperator(value) {
    const token = this.peek();
    return token?.type === "operator" && token.value === value;
  }

  expect(value) {
    if (!this.isOperator(value)) throw new ExpressionError(`expected "${value}" in expression`);
    this.position += 1;
  }

  parseExpression(depth, level = 0) {
    if (depth > MAX_DEPTH) throw new ExpressionError("expression is nested too deeply");
    if (level === BINARY_LEVELS.length) return this.parseUnary(depth);
    let left = this.parseExpression(depth, level + 1);
    for (;;) {
      const token = this.peek();
      if (token?.type !== "operator" || !BINARY_LEVELS[level].includes(token.value)) return left;
      this.position += 1;
      left = { type: "binary", operator: token.value, left, right: this.parseExpression(depth, level + 1) };
    }
  }

  parseUnary(depth) {
    if (this.isOperator("-") || this.isOperator("!")) {
      const { value } = this.peek();
      this.position += 1;
      return { type: "unary", operator: value, operand: this.parseUnary(depth + 1) };
    }
    return this.parsePrimary(depth);
  }

  parsePrimary(depth) {
    const token = this.peek();
    if (!token) throw new ExpressionError("expression ends unexpectedly");
    this.position += 1;
    if (token.type === "number" || token.type === "string") return { type: "literal", value: token.value };
    if (token.type === "option") return token;
    if (token.type === "path") {
      if (token.item && this.itemDepth === 0) {
        throw new ExpressionError('"@" can only be used inside the item arguments of count, sum, avg, min and max');
      }
      if (!token.item) {
        if (token.source) this.sources.add(token.source);
        else this.usesDefaultSource = true;
      }
      return token;
    }
    if (token.type === "operator" && token.value === "(") {
      const inner = this.parseExpression(depth + 1);
      this.expect(")");
      return inner;
    }
    if (token.type === "name") {
      if (["true", "false", "null"].includes(token.value)) {
        return { type: "literal", value: token.value === "null" ? null : token.value === "true" };
      }
      return this.parseCall(token.value, depth);
    }
    throw new ExpressionError(`unexpected "${token.value}" in expression`);
  }

  parseCall(name, depth) {
    const spec = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
    if (!spec) throw new ExpressionError(`unknown function "${name}"`);
    this.expect("(");
    const args = [];
    while (!this.isOperator(")")) {
      const perItem = ITEM_ARGUMENTS[name]?.includes(args.length);
      if (perItem) this.itemDepth += 1;
      args.push(this.parseExpression(depth + 1));
      if (perItem) this.itemDepth -= 1;
      if (!this.isOperator(",")) break;
      this.position += 1;
    }
    this.expect(")");
    if (args.length < spec.min || args.length > spec.max) {
      throw new ExpressionError(
        `${name}() takes ${spec.min === spec.max ? spec.min : `${spec.min}-${spec.max}`} arguments`,
      );
    }
    return { type: "call", name, args };
  }
}

// Returns { ast, sources, usesDefaultSource }. Throws ExpressionError for anything unsupported.
export function parseExpression(text) {
  if (typeof text !== "string" || text.trim().length === 0)
    throw new ExpressionError("expression must be a non-empty string");
  if (text.length > MAX_LENGTH)
    throw new ExpressionError(`expression must not be longer than ${MAX_LENGTH} characters`);
  const parser = new Parser(tokenize(text));
  const ast = parser.parseExpression(0);
  if (parser.peek()) throw new ExpressionError(`unexpected "${parser.peek().value}" in expression`);
  return { ast, sources: [...parser.sources], usesDefaultSource: parser.usesDefaultSource };
}

function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === "boolean") return Number(value);
  return null;
}

function arithmetic(operator, left, right) {
  if (left === null || right === null || left === undefined || right === undefined) return null;
  if (operator === "+" && (typeof left === "string" || typeof right === "string")) return `${left}${right}`;
  const a = toNumber(left);
  const b = toNumber(right);
  if (a === null || b === null) return null;
  let result;
  switch (operator) {
    case "+":
      result = a + b;
      break;
    case "-":
      result = a - b;
      break;
    case "*":
      result = a * b;
      break;
    case "/":
      result = b === 0 ? null : a / b;
      break;
    default:
      result = b === 0 ? null : a % b;
  }
  return Number.isFinite(result) ? result : null;
}

function compare(operator, left, right) {
  if (operator === "==") return left === right;
  if (operator === "!=") return left !== right;
  if (left === null || right === null || left === undefined || right === undefined) return false;
  const bothStrings = typeof left === "string" && typeof right === "string";
  const a = bothStrings ? left : toNumber(left);
  const b = bothStrings ? right : toNumber(right);
  if (a === null || b === null) return false;
  switch (operator) {
    case "<":
      return a < b;
    case "<=":
      return a <= b;
    case ">":
      return a > b;
    default:
      return a >= b;
  }
}

function listItems(value) {
  if (Array.isArray(value)) return value;
  if (value !== null && typeof value === "object") return Object.values(value);
  return null;
}

function aggregate(name, args, context) {
  const items = listItems(evaluate(args[0], context));
  if (items === null) return null;

  if (name === "count") {
    if (!args[1]) return items.length;
    return items.filter((item) => evaluate(args[1], { ...context, item })).length;
  }

  const selected = args[2] ? items.filter((item) => evaluate(args[2], { ...context, item })) : items;
  const numbers = selected
    .map((item) => toNumber(args[1] ? evaluate(args[1], { ...context, item }) : item))
    .filter((value) => value !== null);
  if (name === "sum") return numbers.reduce((total, value) => total + value, 0);
  if (numbers.length === 0) return null;
  if (name === "avg") return numbers.reduce((total, value) => total + value, 0) / numbers.length;
  return name === "min" ? Math.min(...numbers) : Math.max(...numbers);
}

function call(name, args, context) {
  switch (name) {
    case "count":
    case "sum":
    case "avg":
    case "min":
    case "max":
      return aggregate(name, args, context);
    case "round": {
      const value = toNumber(evaluate(args[0], context));
      const digits = args[1] ? toNumber(evaluate(args[1], context)) : 0;
      if (value === null || digits === null) return null;
      const factor = 10 ** Math.min(Math.max(Math.trunc(digits), 0), 10);
      return Math.round(value * factor) / factor;
    }
    case "coalesce": {
      for (const arg of args) {
        const value = evaluate(arg, context);
        if (value !== null && value !== undefined) return value;
      }
      return null;
    }
    case "if":
      return evaluate(args[0], context) ? evaluate(args[1], context) : evaluate(args[2], context);
    case "lower":
    case "upper": {
      const value = evaluate(args[0], context);
      if (value === null || value === undefined || typeof value === "object") return null;
      return name === "lower" ? String(value).toLowerCase() : String(value).toUpperCase();
    }
    case "header": {
      // header("request", "x-total-count"): a response header of a request, for APIs that put counts in headers.
      const source = args[0].type === "literal" ? args[0].value : null;
      const name = args[1].type === "literal" ? args[1].value : null;
      if (typeof source !== "string" || typeof name !== "string") return null;
      const headers = context.headers?.[source];
      const value = headers?.[name.toLowerCase()];
      return value === undefined || value === null ? null : String(value);
    }
    case "capitalize": {
      const value = evaluate(args[0], context);
      if (typeof value !== "string" || value.length === 0) return value ?? null;
      return value.charAt(0).toUpperCase() + value.slice(1);
    }
    case "collect": {
      // collect(list, @.nested): the nested lists of all items joined into one list.
      const items = listItems(evaluate(args[0], context));
      if (items === null) return null;
      return items.flatMap((item) => {
        const nested = evaluate(args[1], { ...context, item });
        return Array.isArray(nested) ? nested : [];
      });
    }
    case "join": {
      // join(list, ", "): the items of a list as text, separated by the given string.
      const items = evaluate(args[0], context);
      if (!Array.isArray(items)) return null;
      const separator = evaluate(args[1], context);
      return items
        .map((item) => (item === null || item === undefined ? "" : String(item)))
        .join(String(separator ?? ""));
    }
    case "now":
      // Milliseconds since the epoch, for widgets that compare dates with the current time.
      return Date.now();
    case "timestamp": {
      const value = evaluate(args[0], context);
      if (typeof value === "number") return Number.isFinite(value) ? value : null;
      if (typeof value !== "string" || value.trim() === "") return null;
      const parsed = Date.parse(value);
      return Number.isNaN(parsed) ? null : parsed;
    }
    case "contains": {
      const haystack = evaluate(args[0], context);
      const needle = evaluate(args[1], context);
      if (typeof haystack === "string") return typeof needle === "string" && haystack.includes(needle);
      if (Array.isArray(haystack)) return haystack.includes(needle);
      return false;
    }
    case "unitBytes": {
      // unitBytes("2.5 M"): a size text with a binary unit (B, K, M, G, T, P) as a number of bytes.
      const value = evaluate(args[0], context);
      if (typeof value !== "string") return null;
      const units = ["B", "K", "M", "G", "T", "P"];
      const [number, unit] = value.split(" ");
      const index = units.indexOf(unit);
      if (index === -1) return 0;
      const parsed = parseFloat(number);
      return Number.isNaN(parsed) ? 0 : parsed * 1024 ** index;
    }
    case "pick": {
      // The "value" expression of the first list item that matches the filter, null if none matches.
      const items = listItems(evaluate(args[0], context));
      if (items === null) return null;
      const match = items.find((item) => evaluate(args[1], { ...context, item }));
      return match === undefined ? null : evaluate(args[2], { ...context, item: match });
    }
    default:
      return toNumber(evaluate(args[0], context));
  }
}

// `context`: { sources: { requestName: json }, defaultSource: requestName, options, item }.
export function evaluate(node, context) {
  switch (node.type) {
    case "literal":
      return node.value;
    case "option": {
      const value = context.options?.[node.name];
      return value === undefined || value === "" || typeof value === "object" ? null : value;
    }
    case "path": {
      const root = node.item ? context.item : context.sources[node.source ?? context.defaultSource];
      return evaluateJsonPath(node.segments, root === undefined ? null : root, context.options);
    }
    case "unary": {
      const value = evaluate(node.operand, context);
      if (node.operator === "!") return !value;
      return value === null ? null : arithmetic("-", 0, value);
    }
    case "binary": {
      if (node.operator === "&&") return evaluate(node.left, context) && evaluate(node.right, context);
      if (node.operator === "||") return evaluate(node.left, context) || evaluate(node.right, context);
      const left = evaluate(node.left, context);
      const right = evaluate(node.right, context);
      if (["==", "!=", "<", "<=", ">", ">="].includes(node.operator)) return compare(node.operator, left, right);
      return arithmetic(node.operator, left, right);
    }
    default:
      return call(node.name, node.args, context);
  }
}

export function evaluateExpression(parsed, context) {
  const value = evaluate(parsed.ast, context);
  // Only scalars may leave the engine, a path to an object or list would leak raw response data.
  if (value === null || value === undefined) return null;
  return typeof value === "object" ? null : value;
}

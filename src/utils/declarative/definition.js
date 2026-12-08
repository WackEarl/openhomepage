import { existsSync, readFileSync, statSync } from "fs";
import path from "path";

import { AUTH_TYPES } from "./auth";
import { ExpressionError, parseExpression } from "./expression";
import { parseJsonPath } from "./jsonpath";
import { matchesWhen, templateOptions } from "./template";

import { CONF_DIR } from "utils/config/config";
import { loadYaml } from "utils/config/yaml";

// Declarative widget definitions live in CONF_DIR/widgets/<type>.yaml. Note: this folder is
// unrelated to CONF_DIR/widgets.yaml, which configures the information widgets.
export const DEFINITION_FOLDER = "widgets";
export const SCHEMA_VERSION = 1;
export const DEFAULT_REFRESH_INTERVAL = 10_000;
export const MIN_REFRESH_INTERVAL = 1_000;

const TYPE_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const NAME_PATTERN = /^[A-Za-z][\w-]{0,63}$/;
const HEADER_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const METHODS = ["GET", "POST"];
const MAX_REQUESTS = 8;
const FORMAT_KEYS = [
  "format",
  "scale",
  "remap",
  "translateRemap",
  "prefix",
  "suffix",
  "suffixKey",
  "relativePrefix",
  "relativeAgo",
  "locale",
  "dateStyle",
  "timeStyle",
  "style",
  "numeric",
  "decimals",
  "maximumFractionDigits",
  "binary",
];

const TOP_LEVEL_KEYS = [
  "schemaVersion",
  "id",
  "auth",
  "headers",
  "options",
  "requests",
  "fields",
  "defaultFields",
  "defaultFieldsWhen",
  "refreshInterval",
  "allowedHosts",
];
const AUTH_KEYS = {
  none: [],
  basic: ["username", "password"],
  bearer: ["token"],
  header: ["name", "value"],
  login: ["request", "token", "tokenFrom", "cookie", "header", "value", "ttl", "retryStatus", "retryIfEmpty"],
};
const OPTION_NAME_PATTERN = /^[A-Za-z_]\w*$/;
const LOGIN_STRING_KEYS = ["header", "value"];
export const DEFAULT_LOGIN_TTL = 3600;
export const DEFAULT_RETRY_STATUS = [401, 403];
// Where the login token comes from: the JSON body (auth.token) or a Set-Cookie header (auth.cookie).
const TOKEN_SOURCES = ["body", "cookie"];
const COOKIE_NAME_PATTERN = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const REQUEST_KEYS = ["path", "method", "query", "body", "when", "host"];
const FIELD_KEYS = ["label", "source", "path", "value", "showIf", ...FORMAT_KEYS];

export class DefinitionError extends Error {}

function fail(message) {
  throw new DefinitionError(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function checkKeys(object, allowed, where) {
  Object.keys(object).forEach((key) => {
    if (!allowed.includes(key)) fail(`unknown key "${key}" in ${where}`);
  });
}

function checkString(value, where) {
  if (typeof value !== "string" || value.length === 0) fail(`${where} must be a non-empty string`);
}

export function definitionFile(type) {
  if (typeof type !== "string" || !TYPE_PATTERN.test(type)) return null;
  return path.join(CONF_DIR, DEFINITION_FOLDER, `${type}.yaml`);
}

export function hasDefinition(type) {
  try {
    const file = definitionFile(type);
    return Boolean(file) && existsSync(file) && statSync(file).isFile();
  } catch {
    return false;
  }
}

function validatePath(requestPath, where) {
  checkString(requestPath, where);
  // A relative path, a protocol-relative "//host" or a backslash could change the target host.
  if (!requestPath.startsWith("/") || requestPath.startsWith("//") || requestPath.includes("\\")) {
    fail(`${where} must start with a single "/"`);
  }
  if (requestPath.includes("@") || requestPath.includes("?") || requestPath.includes("#")) {
    fail(`${where} must not contain "@", "?" or "#" (use "query" for query parameters)`);
  }
  // The URL parser would resolve these and leave the path prefix of the service url.
  if (requestPath.split("/").some((segment) => /^(\.|%2e){1,2}$/i.test(segment))) {
    fail(`${where} must not contain "." or ".." segments`);
  }
}

// A fixed host is an https origin written out in the definition: "https://host" with an optional port,
// no path, no credentials, no query. It is never built from widget options.
function parseFixedHost(value, where) {
  checkString(value, where);
  if (templateOptions(value).length > 0) fail(`${where} must not contain placeholders`);
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`${where} must be an https origin like "https://api.example.com"`);
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.pathname !== "/" && url.pathname !== "") ||
    url.search ||
    url.hash
  ) {
    fail(`${where} must be an https origin like "https://api.example.com"`);
  }
  return url.origin;
}

function validateAllowedHosts(allowedHosts) {
  if (allowedHosts === undefined) return [];
  if (!Array.isArray(allowedHosts) || allowedHosts.length === 0) fail("allowedHosts must be a non-empty list");
  return allowedHosts.map((host, index) => parseFixedHost(host, `allowedHosts[${index}]`));
}

function validateWhen(when, where) {
  if (!isPlainObject(when) || Object.keys(when).length === 0) fail(`${where} must be an object of option conditions`);
  Object.entries(when).forEach(([name, expected]) => {
    if (!OPTION_NAME_PATTERN.test(name)) fail(`${where}: "${name}" is not a valid option name`);
    if (!["string", "number", "boolean"].includes(typeof expected)) {
      fail(`${where}.${name} must be a string, number, true or false`);
    }
  });
  return when;
}

function validateOptions(options) {
  if (options === undefined) return {};
  if (!isPlainObject(options)) fail("options must be an object");
  return Object.fromEntries(
    Object.entries(options).map(([name, spec]) => {
      if (!OPTION_NAME_PATTERN.test(name) || name === "url") fail(`options: "${name}" is not a valid option name`);
      if (!isPlainObject(spec)) fail(`options.${name} must be an object`);
      checkKeys(spec, ["default", "values"], `options.${name}`);
      const isScalar = (value) => ["string", "number", "boolean"].includes(typeof value);
      if (spec.default !== undefined && !isScalar(spec.default)) fail(`options.${name}.default must be a scalar`);
      if (spec.values !== undefined) {
        if (!Array.isArray(spec.values) || spec.values.length === 0 || !spec.values.every(isScalar)) {
          fail(`options.${name}.values must be a list of scalars`);
        }
        if (spec.default !== undefined && !spec.values.map(String).includes(String(spec.default))) {
          fail(`options.${name}.default must be one of its values`);
        }
      }
      return [name, spec];
    }),
  );
}

// "auth" is one block, or a list of blocks that each have a "when" condition on widget options. The
// first block whose condition matches is used (see selectAuth in handler.js).
function validateAuthBlocks(auth, allowedHosts) {
  if (!Array.isArray(auth)) return validateAuth(auth, "auth", allowedHosts);
  if (auth.length === 0) fail("auth must not be an empty list");
  return auth.map((block, index) => validateAuth(block, `auth[${index}]`, allowedHosts));
}

function validateAuth(auth, where, allowedHosts) {
  if (auth === undefined) return { type: "none" };
  if (!isPlainObject(auth)) fail(`${where} must be an object`);
  const type = auth.type ?? "none";
  if (!AUTH_TYPES.includes(type)) fail(`${where}.type must be one of ${AUTH_TYPES.join(", ")}`);
  checkKeys(auth, ["type", "when", ...AUTH_KEYS[type]], where);
  const when = auth.when === undefined ? undefined : validateWhen(auth.when, `${where}.when`);
  if (type === "login") return { ...validateLogin(auth, allowedHosts), when };
  if (type === "header") {
    checkString(auth.name, `${where}.name`);
    if (!HEADER_NAME_PATTERN.test(auth.name)) fail(`${where}.name is not a valid header name`);
    checkString(auth.value, `${where}.value`);
  }
  AUTH_KEYS[type].forEach((key) => {
    if (auth[key] !== undefined) checkString(auth[key], `${where}.${key}`);
  });
  return { ...auth, type, when };
}

function validateHeaders(headers) {
  if (headers === undefined) return {};
  if (!isPlainObject(headers)) fail("headers must be an object");
  Object.entries(headers).forEach(([name, value]) => {
    if (!HEADER_NAME_PATTERN.test(name)) fail(`headers: "${name}" is not a valid header name`);
    checkString(value, `headers.${name}`);
  });
  return headers;
}

function validateRequest(request, where, defaultMethod = "GET", allowedHosts = []) {
  if (!isPlainObject(request)) fail(`${where} must be an object`);
  checkKeys(request, REQUEST_KEYS, where);
  validatePath(request.path, `${where}.path`);
  let host;
  if (request.host !== undefined) {
    host = parseFixedHost(request.host, `${where}.host`);
    if (!allowedHosts.includes(host)) fail(`${where}.host must be listed in allowedHosts`);
  }
  const method = (request.method ?? defaultMethod).toUpperCase();
  if (!METHODS.includes(method)) fail(`${where}.method must be GET or POST`);
  if (request.query !== undefined) {
    if (!isPlainObject(request.query)) fail(`${where}.query must be an object`);
    Object.entries(request.query).forEach(([key, value]) => {
      const values = Array.isArray(value) ? value : [value];
      if (values.length === 0 || !values.every((item) => ["string", "number", "boolean"].includes(typeof item))) {
        fail(`${where}.query.${key} must be a string, number or boolean, or a list of them`);
      }
    });
  }
  if (request.body !== undefined && method !== "POST") fail(`${where}.body needs method POST`);
  const when = request.when === undefined ? undefined : validateWhen(request.when, `${where}.when`);
  return { ...request, method, when, ...(host ? { host } : {}) };
}

function validateLogin(auth, allowedHosts) {
  if (auth.request === undefined) fail("auth.request is required for login");
  const request = validateRequest(auth.request, "auth.request", "POST", allowedHosts);
  if (request.when !== undefined) fail('auth.request must not have "when"');
  const tokenFrom = auth.tokenFrom ?? "body";
  if (!TOKEN_SOURCES.includes(tokenFrom)) fail(`auth.tokenFrom must be one of ${TOKEN_SOURCES.join(", ")}`);
  let cookie;
  if (tokenFrom === "cookie") {
    if (auth.token !== undefined)
      fail('auth.token is a JSON path of the login response body and cannot be used with tokenFrom "cookie"');
    checkString(auth.cookie, "auth.cookie");
    if (!COOKIE_NAME_PATTERN.test(auth.cookie)) fail("auth.cookie is not a valid cookie name");
    cookie = auth.cookie;
  } else if (auth.cookie !== undefined) {
    fail('auth.cookie needs tokenFrom "cookie"');
  }
  const token = auth.token ?? "$.token";
  try {
    parseJsonPath(token);
  } catch (error) {
    fail(`auth.token: ${error.message}`);
  }
  LOGIN_STRING_KEYS.forEach((key) => {
    if (auth[key] !== undefined) checkString(auth[key], `auth.${key}`);
  });
  const header = auth.header ?? (tokenFrom === "cookie" ? "Cookie" : "Authorization");
  if (!HEADER_NAME_PATTERN.test(header)) fail("auth.header is not a valid header name");
  const value = auth.value ?? (tokenFrom === "cookie" ? `${cookie}={token}` : "Bearer {token}");
  if (!templateOptions(value).includes("token")) fail('auth.value must contain "{token}"');
  const ttl = auth.ttl ?? DEFAULT_LOGIN_TTL;
  if (!Number.isInteger(ttl) || ttl < 1) fail("auth.ttl must be a positive number of seconds");
  const retryStatus = auth.retryStatus ?? DEFAULT_RETRY_STATUS;
  if (!Array.isArray(retryStatus) || retryStatus.some((s) => !Number.isInteger(s) || s < 400 || s > 499)) {
    fail("auth.retryStatus must be a list of 4xx status codes");
  }
  let retryIfEmpty;
  if (auth.retryIfEmpty !== undefined) {
    if (!isPlainObject(auth.retryIfEmpty)) fail("auth.retryIfEmpty must be an object with source and path");
    checkKeys(auth.retryIfEmpty, ["source", "path"], "auth.retryIfEmpty");
    checkString(auth.retryIfEmpty.source, "auth.retryIfEmpty.source");
    try {
      parseJsonPath(auth.retryIfEmpty.path);
    } catch (error) {
      fail(`auth.retryIfEmpty.path: ${error.message}`);
    }
    retryIfEmpty = { source: auth.retryIfEmpty.source, path: auth.retryIfEmpty.path };
  }
  return {
    type: "login",
    request,
    token,
    tokenFrom,
    ...(cookie ? { cookie } : {}),
    header,
    value,
    ttl,
    retryStatus,
    retryIfEmpty,
  };
}

function validateRequests(requests, allowedHosts) {
  if (!isPlainObject(requests) || Object.keys(requests).length === 0) fail("requests must define at least one request");
  if (Object.keys(requests).length > MAX_REQUESTS) fail(`requests must not define more than ${MAX_REQUESTS} requests`);

  return Object.fromEntries(
    Object.entries(requests).map(([name, request]) => {
      if (!NAME_PATTERN.test(name)) fail(`request name "${name}" is invalid`);
      return [name, validateRequest(request, `requests.${name}`, "GET", allowedHosts)];
    }),
  );
}

function validateFieldSource(id, field, requestNames) {
  const where = `fields.${id}`;
  const soleRequest = requestNames.length === 1 ? requestNames[0] : undefined;
  const source = field.source ?? soleRequest;
  if (field.source !== undefined && !requestNames.includes(field.source)) {
    fail(`${where}.source must name one of the requests`);
  }

  if (field.value === undefined) {
    if (!requestNames.includes(source)) fail(`${where}.source must name one of the requests`);
    const fieldPath = field.path ?? "$";
    try {
      parseJsonPath(fieldPath);
    } catch (error) {
      fail(`${where}.path: ${error.message}`);
    }
    return { ...field, source, path: fieldPath };
  }

  if (field.path !== undefined) fail(`${where} must have either "path" or "value", not both`);
  let expression;
  try {
    expression = parseExpression(field.value);
  } catch (error) {
    if (!(error instanceof ExpressionError)) throw error;
    fail(`${where}.value: ${error.message}`);
  }
  expression.sources.forEach((name) => {
    if (!requestNames.includes(name)) fail(`${where}.value: "$${name}" is not a request name`);
  });
  if (expression.usesDefaultSource && source === undefined) {
    fail(`${where}.value: "$" needs "source" because there is more than one request, or use "$name"`);
  }
  return { ...field, source, expression };
}

// "showIf" is an expression, the field is left out of the widget while it is false or empty.
function validateFieldValue(id, field, requestNames) {
  const validated = validateFieldSource(id, field, requestNames);
  if (field.showIf === undefined) return validated;

  const where = `fields.${id}.showIf`;
  let showIf;
  try {
    showIf = parseExpression(field.showIf);
  } catch (error) {
    if (!(error instanceof ExpressionError)) throw error;
    fail(`${where}: ${error.message}`);
  }
  showIf.sources.forEach((name) => {
    if (!requestNames.includes(name)) fail(`${where}: "$${name}" is not a request name`);
  });
  if (showIf.usesDefaultSource && validated.source === undefined) {
    fail(`${where}: "$" needs "source" because there is more than one request, or use "$name"`);
  }
  return { ...validated, showIfExpression: showIf };
}

function validateFields(fields, requestNames, optionNames) {
  if (!isPlainObject(fields) || Object.keys(fields).length === 0) fail("fields must define at least one field");

  return Object.fromEntries(
    Object.entries(fields).map(([id, field]) => {
      if (!NAME_PATTERN.test(id)) fail(`field id "${id}" is invalid`);
      if (!isPlainObject(field)) fail(`fields.${id} must be an object`);
      checkKeys(field, FIELD_KEYS, `fields.${id}`);
      if (field.label !== undefined) checkString(field.label, `fields.${id}.label`);
      if (field.remap !== undefined && !Array.isArray(field.remap)) fail(`fields.${id}.remap must be a list`);
      ["decimals", "maximumFractionDigits"].forEach((key) => {
        const value = field[key];
        if (value === undefined) return;
        const reference = typeof value === "string" ? OPTION_REFERENCE.exec(value) : null;
        if (reference) {
          if (!optionNames.includes(reference[1]))
            fail(`fields.${id}.${key}: "${reference[1]}" is not a declared option`);
        } else if (!Number.isInteger(value) || value < 0 || value > 20) {
          fail(`fields.${id}.${key} must be a whole number from 0 to 20 or an option name in braces`);
        }
      });
      if (field.binary !== undefined && typeof field.binary !== "boolean") {
        fail(`fields.${id}.binary must be true or false`);
      }
      if (field.translateRemap !== undefined && typeof field.translateRemap !== "boolean") {
        fail(`fields.${id}.translateRemap must be true or false`);
      }
      return [id, validateFieldValue(id, field, requestNames)];
    }),
  );
}

// Other default fields for widget options, for widgets whose first fields depend on an option such as
// a version. The first entry whose condition matches replaces "defaultFields".
function validateDefaultFieldsWhen(defaultFieldsWhen, fields) {
  if (defaultFieldsWhen === undefined) return [];
  if (!Array.isArray(defaultFieldsWhen)) fail("defaultFieldsWhen must be a list");
  return defaultFieldsWhen.map((entry, index) => {
    const where = `defaultFieldsWhen[${index}]`;
    if (!isPlainObject(entry)) fail(`${where} must be an object`);
    checkKeys(entry, ["when", "fields"], where);
    const when = validateWhen(entry.when, `${where}.when`);
    if (!Array.isArray(entry.fields) || entry.fields.some((id) => !fields[id])) {
      fail(`${where}.fields must list field ids`);
    }
    return { when, fields: entry.fields };
  });
}

// String leaves of a JSON body, where templates may appear.
function bodyTemplates(body) {
  if (typeof body === "string") return [body];
  if (Array.isArray(body)) return body.flatMap(bodyTemplates);
  if (body && typeof body === "object") return Object.values(body).flatMap(bodyTemplates);
  return [];
}

function requestTemplates(request) {
  return [request.path, ...Object.values(request.query ?? {}).map(String), ...bodyTemplates(request.body)];
}

function authTemplates(auth) {
  if (auth.type === "login") return [auth.value, ...requestTemplates(auth.request)];
  return AUTH_KEYS[auth.type].map((key) => auth[key]).filter(Boolean);
}

export function validateDefinition(raw, type) {
  if (!isPlainObject(raw)) fail("definition must be a YAML mapping");
  checkKeys(raw, TOP_LEVEL_KEYS, "definition");
  if (raw.schemaVersion !== SCHEMA_VERSION) fail(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (raw.id !== type) fail(`id "${raw.id}" must match the file name "${type}"`);

  const allowedHosts = validateAllowedHosts(raw.allowedHosts);
  const auth = validateAuthBlocks(raw.auth, allowedHosts);
  const headers = validateHeaders(raw.headers);
  const options = validateOptions(raw.options);
  const requests = validateRequests(raw.requests, allowedHosts);
  const fields = validateFields(raw.fields, Object.keys(requests), Object.keys(options));
  [auth].flat().forEach((block) => {
    if (block.retryIfEmpty && !requests[block.retryIfEmpty.source]) {
      fail("auth.retryIfEmpty.source must name one of the requests");
    }
  });

  const defaultFields = raw.defaultFields ?? Object.keys(fields).slice(0, 4);
  if (!Array.isArray(defaultFields) || defaultFields.some((id) => !fields[id])) {
    fail("defaultFields must list field ids");
  }

  const defaultFieldsWhen = validateDefaultFieldsWhen(raw.defaultFieldsWhen, fields);

  const refreshInterval = raw.refreshInterval ?? DEFAULT_REFRESH_INTERVAL;
  if (!Number.isInteger(refreshInterval) || refreshInterval < MIN_REFRESH_INTERVAL) {
    fail(`refreshInterval must be an integer of at least ${MIN_REFRESH_INTERVAL} ms`);
  }

  // A definition may only template widget options, never the target URL itself.
  const templates = [
    ...Object.values(headers),
    ...[auth].flat().flatMap(authTemplates),
    ...Object.values(requests).flatMap(requestTemplates),
  ];
  if (templates.some((template) => templateOptions(template).includes("url"))) {
    fail('"{url}" must not be used in templates, the service url is always the request base');
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    id: type,
    auth,
    headers,
    options,
    requests,
    fields,
    defaultFields,
    defaultFieldsWhen,
    refreshInterval,
    allowedHosts,
  };
}

// Reads the definition on every call, so edits apply without a restart or rebuild.
export function loadDefinition(type) {
  const file = definitionFile(type);
  if (!file) fail(`invalid widget type "${type}"`);
  let raw;
  try {
    raw = loadYaml(readFileSync(file, "utf8"));
  } catch (error) {
    // Do not leak absolute server paths to the browser.
    fail(`cannot read ${DEFINITION_FOLDER}/${type}.yaml: ${error.reason ?? error.code ?? error.name}`);
  }
  return validateDefinition(raw, type);
}

const OPTION_REFERENCE = /^\{([A-Za-z_]\w*)\}$/;

// "decimals" and "maximumFractionDigits" are a number or the name of an option in braces. Here an option
// becomes its number: a missing, negative or invalid value means no digits, like the built-in widgets do.
function publicField(field, options) {
  const entries = Object.entries(field).filter(([key]) => key === "label" || FORMAT_KEYS.includes(key));
  return Object.fromEntries(
    entries.map(([key, value]) => {
      const reference = ["decimals", "maximumFractionDigits"].includes(key) && OPTION_REFERENCE.exec(String(value));
      if (!reference) return [key, value];
      const number = Number(options?.[reference[1]]);
      return [key, Number.isInteger(number) && number >= 0 && number <= 20 ? number : 0];
    }),
  );
}

// The public part of a definition that the browser needs to render the widget. Requests, auth and
// headers stay on the server.
export function publicSpec(definition, options) {
  const conditional = definition.defaultFieldsWhen.find((entry) => matchesWhen(entry.when, options));
  return {
    defaultFields: conditional ? conditional.fields : definition.defaultFields,
    refreshInterval: definition.refreshInterval,
    fields: Object.fromEntries(
      Object.entries(definition.fields).map(([id, field]) => [id, publicField(field, options)]),
    ),
  };
}

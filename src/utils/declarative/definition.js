import { existsSync, readFileSync, statSync } from "fs";
import path from "path";

import { AUTH_TYPES } from "./auth";
import { parseJsonPath } from "./jsonpath";
import { templateOptions } from "./template";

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
  "prefix",
  "suffix",
  "locale",
  "dateStyle",
  "timeStyle",
  "style",
  "numeric",
];

const TOP_LEVEL_KEYS = [
  "schemaVersion",
  "id",
  "auth",
  "headers",
  "requests",
  "fields",
  "defaultFields",
  "refreshInterval",
];
const AUTH_KEYS = {
  none: [],
  basic: ["username", "password"],
  bearer: ["token"],
  header: ["name", "value"],
  login: ["request", "token", "header", "value", "ttl", "retryStatus", "retryIfEmpty"],
};
const LOGIN_STRING_KEYS = ["header", "value"];
export const DEFAULT_LOGIN_TTL = 3600;
export const DEFAULT_RETRY_STATUS = [401, 403];
const REQUEST_KEYS = ["path", "method", "query", "body"];
const FIELD_KEYS = ["label", "source", "path", ...FORMAT_KEYS];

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
}

function validateAuth(auth) {
  if (auth === undefined) return { type: "none" };
  if (!isPlainObject(auth)) fail("auth must be an object");
  const type = auth.type ?? "none";
  if (!AUTH_TYPES.includes(type)) fail(`auth.type must be one of ${AUTH_TYPES.join(", ")}`);
  checkKeys(auth, ["type", ...AUTH_KEYS[type]], "auth");
  if (type === "login") return validateLogin(auth);
  if (type === "header") {
    checkString(auth.name, "auth.name");
    if (!HEADER_NAME_PATTERN.test(auth.name)) fail("auth.name is not a valid header name");
    checkString(auth.value, "auth.value");
  }
  AUTH_KEYS[type].forEach((key) => {
    if (auth[key] !== undefined) checkString(auth[key], `auth.${key}`);
  });
  return { ...auth, type };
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

function validateRequest(request, where, defaultMethod = "GET") {
  if (!isPlainObject(request)) fail(`${where} must be an object`);
  checkKeys(request, REQUEST_KEYS, where);
  validatePath(request.path, `${where}.path`);
  const method = (request.method ?? defaultMethod).toUpperCase();
  if (!METHODS.includes(method)) fail(`${where}.method must be GET or POST`);
  if (request.query !== undefined) {
    if (!isPlainObject(request.query)) fail(`${where}.query must be an object`);
    Object.entries(request.query).forEach(([key, value]) => {
      if (!["string", "number", "boolean"].includes(typeof value)) {
        fail(`${where}.query.${key} must be a string, number or boolean`);
      }
    });
  }
  if (request.body !== undefined && method !== "POST") fail(`${where}.body needs method POST`);
  return { ...request, method };
}

function validateLogin(auth) {
  if (auth.request === undefined) fail("auth.request is required for login");
  const request = validateRequest(auth.request, "auth.request", "POST");
  const token = auth.token ?? "$.token";
  try {
    parseJsonPath(token);
  } catch (error) {
    fail(`auth.token: ${error.message}`);
  }
  LOGIN_STRING_KEYS.forEach((key) => {
    if (auth[key] !== undefined) checkString(auth[key], `auth.${key}`);
  });
  const header = auth.header ?? "Authorization";
  if (!HEADER_NAME_PATTERN.test(header)) fail("auth.header is not a valid header name");
  const value = auth.value ?? "Bearer {token}";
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
  return { type: "login", request, token, header, value, ttl, retryStatus, retryIfEmpty };
}

function validateRequests(requests) {
  if (!isPlainObject(requests) || Object.keys(requests).length === 0) fail("requests must define at least one request");
  if (Object.keys(requests).length > MAX_REQUESTS) fail(`requests must not define more than ${MAX_REQUESTS} requests`);

  return Object.fromEntries(
    Object.entries(requests).map(([name, request]) => {
      if (!NAME_PATTERN.test(name)) fail(`request name "${name}" is invalid`);
      return [name, validateRequest(request, `requests.${name}`)];
    }),
  );
}

function validateFields(fields, requestNames) {
  if (!isPlainObject(fields) || Object.keys(fields).length === 0) fail("fields must define at least one field");

  return Object.fromEntries(
    Object.entries(fields).map(([id, field]) => {
      if (!NAME_PATTERN.test(id)) fail(`field id "${id}" is invalid`);
      if (!isPlainObject(field)) fail(`fields.${id} must be an object`);
      checkKeys(field, FIELD_KEYS, `fields.${id}`);
      const source = field.source ?? (requestNames.length === 1 ? requestNames[0] : undefined);
      if (!requestNames.includes(source)) fail(`fields.${id}.source must name one of the requests`);
      const fieldPath = field.path ?? "$";
      try {
        parseJsonPath(fieldPath);
      } catch (error) {
        fail(`fields.${id}.path: ${error.message}`);
      }
      if (field.label !== undefined) checkString(field.label, `fields.${id}.label`);
      if (field.remap !== undefined && !Array.isArray(field.remap)) fail(`fields.${id}.remap must be a list`);
      return [id, { ...field, source, path: fieldPath }];
    }),
  );
}

export function validateDefinition(raw, type) {
  if (!isPlainObject(raw)) fail("definition must be a YAML mapping");
  checkKeys(raw, TOP_LEVEL_KEYS, "definition");
  if (raw.schemaVersion !== SCHEMA_VERSION) fail(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (raw.id !== type) fail(`id "${raw.id}" must match the file name "${type}"`);

  const auth = validateAuth(raw.auth);
  const headers = validateHeaders(raw.headers);
  const requests = validateRequests(raw.requests);
  const fields = validateFields(raw.fields, Object.keys(requests));
  if (auth.retryIfEmpty && !requests[auth.retryIfEmpty.source]) {
    fail("auth.retryIfEmpty.source must name one of the requests");
  }

  const defaultFields = raw.defaultFields ?? Object.keys(fields).slice(0, 4);
  if (!Array.isArray(defaultFields) || defaultFields.some((id) => !fields[id])) {
    fail("defaultFields must list field ids");
  }

  const refreshInterval = raw.refreshInterval ?? DEFAULT_REFRESH_INTERVAL;
  if (!Number.isInteger(refreshInterval) || refreshInterval < MIN_REFRESH_INTERVAL) {
    fail(`refreshInterval must be an integer of at least ${MIN_REFRESH_INTERVAL} ms`);
  }

  // A definition may only template widget options, never the target URL itself.
  const templates = [
    ...Object.values(headers),
    ...(auth.type === "login"
      ? [auth.value, auth.request.path, ...Object.values(auth.request.query ?? {})]
      : AUTH_KEYS[auth.type].map((key) => auth[key]).filter(Boolean)),
    ...Object.values(requests).flatMap((request) => [request.path, ...Object.values(request.query ?? {})]),
  ];
  if (templates.some((template) => templateOptions(template).includes("url"))) {
    fail('"{url}" must not be used in templates, the service url is always the request base');
  }

  return { schemaVersion: SCHEMA_VERSION, id: type, auth, headers, requests, fields, defaultFields, refreshInterval };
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

// The public part of a definition that the browser needs to render the widget. Requests, auth and
// headers stay on the server.
export function publicSpec(definition) {
  return {
    defaultFields: definition.defaultFields,
    refreshInterval: definition.refreshInterval,
    fields: Object.fromEntries(
      Object.entries(definition.fields).map(([id, field]) => [
        id,
        Object.fromEntries(Object.entries(field).filter(([key]) => key === "label" || FORMAT_KEYS.includes(key))),
      ]),
    ),
  };
}

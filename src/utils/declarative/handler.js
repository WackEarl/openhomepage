import buildAuthHeaders from "./auth";
import { DefinitionError, loadDefinition, publicSpec } from "./definition";
import { evaluateJsonPath, parseJsonPath } from "./jsonpath";
import { LoginError, getToken, invalidateToken, loginHeaders, needsRelogin } from "./login";
import { TemplateError, fillBody, fillHeaderValue, fillPath, fillTemplate } from "./template";

import getServiceWidget from "utils/config/service-helpers";
import createLogger from "utils/logger";
import { sanitizeErrorURL } from "utils/proxy/api-helpers";
import { httpProxy } from "utils/proxy/http";

const logger = createLogger("declarativeProxyHandler");

class RequestError extends Error {
  constructor(message, status, url) {
    super(message);
    this.status = status;
    this.url = url;
  }
}

// Parses the service url. Only http(s) is allowed and it is the only host requests may go to.
export function parseBaseUrl(rawUrl) {
  let base;
  try {
    base = new URL(String(rawUrl ?? ""));
  } catch {
    throw new TemplateError('widget option "url" must be an absolute http(s) URL');
  }
  if (base.protocol !== "http:" && base.protocol !== "https:") {
    throw new TemplateError('widget option "url" must be an absolute http(s) URL');
  }
  return base;
}

// Joins the service url and a definition path and makes sure the result stays on the same origin.
export function buildRequestUrl(base, request, options) {
  const basePath = base.pathname.replace(/\/+$/, "");
  const url = new URL(`${basePath}${fillPath(request.path, options)}`, base.origin);
  if (url.origin !== base.origin) {
    throw new TemplateError("request path must not change the host of the service url");
  }
  Object.entries(request.query ?? {}).forEach(([key, value]) => {
    url.searchParams.set(key, fillTemplate(value, options));
  });
  return url;
}

function parseJson(data) {
  const text = Buffer.isBuffer(data) ? data.toString() : data;
  if (typeof text !== "string") return text;
  return JSON.parse(text);
}

// Sends one request and returns { status, json, url }. HTTP errors are returned, not thrown, so the
// caller can decide about a re-login first.
async function sendRequest(name, request, base, headers, options) {
  const url = buildRequestUrl(base, request, options);
  const params = { method: request.method, headers: { Accept: "application/json", ...headers }, maxRedirects: 0 };
  if (request.body !== undefined) {
    params.body = JSON.stringify(fillBody(request.body, options));
    params.headers["Content-Type"] = "application/json";
  }

  let status;
  let data;
  try {
    [status, , data] = await httpProxy(url.toString(), params);
  } catch (error) {
    // httpProxy may reject with [status, error]. Refused redirects (maxRedirects: 0) and most network
    // errors are resolved as HTTP 500 instead and handled below.
    logger.debug("Request %s for %s failed: %s", name, url.origin, error?.[1]?.message ?? error);
    throw new RequestError(`Request "${name}" failed`, 502, url);
  }

  if (status < 200 || status >= 300) {
    logger.debug("Request %s for %s returned HTTP %d", name, url.origin, status);
    return { status, json: null, url };
  }

  try {
    return { status, json: parseJson(data), url };
  } catch {
    throw new RequestError(`Request "${name}" did not return JSON`, 502, url);
  }
}

export async function evaluateDefinition(definition, options) {
  const base = parseBaseUrl(options.url);
  const headers = Object.fromEntries(
    Object.entries(definition.headers).map(([name, value]) => [name, fillHeaderValue(value, options)]),
  );
  Object.assign(headers, buildAuthHeaders(definition.auth, options));

  const entries = Object.entries(definition.requests);
  const runAll = (extraHeaders) =>
    Promise.all(
      entries.map(([name, request]) => sendRequest(name, request, base, { ...headers, ...extraHeaders }, options)),
    );

  let responses;
  if (definition.auth.type === "login") {
    const sendLogin = (name, request) => sendRequest(name, request, base, headers, options);
    let { key, token } = await getToken(definition, base, options, sendLogin);
    responses = await runAll(loginHeaders(definition, options, token));

    if (responses.some((response, i) => needsRelogin(definition, entries[i][0], response))) {
      logger.debug("Declarative widget %s: token rejected, logging in again", definition.id);
      invalidateToken(key);
      ({ key, token } = await getToken(definition, base, options, sendLogin));
      responses = await runAll(loginHeaders(definition, options, token));
    }
  } else {
    responses = await runAll({});
  }

  entries.forEach(([name], i) => {
    const { status, url } = responses[i];
    if (status < 200 || status >= 300) throw new RequestError(`Request "${name}" returned HTTP ${status}`, status, url);
  });
  const bySource = Object.fromEntries(entries.map(([name], i) => [name, responses[i].json]));

  const values = Object.fromEntries(
    Object.entries(definition.fields).map(([id, field]) => [
      id,
      evaluateJsonPath(parseJsonPath(field.path), bySource[field.source]),
    ]),
  );

  return { spec: publicSpec(definition), values };
}

export default async function declarativeProxyHandler(req, res) {
  const { group, service, index } = req.query;
  const widget = group && service ? await getServiceWidget(group, service, index) : null;
  if (!widget) {
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  try {
    const definition = loadDefinition(widget.type);
    return res.status(200).json(await evaluateDefinition(definition, widget));
  } catch (error) {
    if (error instanceof RequestError) {
      return res.status(error.status).json({ error: { message: error.message, url: sanitizeErrorURL(error.url) } });
    }
    if (error instanceof LoginError) {
      return res.status(error.status).json({ error: { message: error.message, url: sanitizeErrorURL(widget.url) } });
    }
    if (error instanceof DefinitionError || error instanceof TemplateError) {
      logger.error("Declarative widget %s: %s", widget.type, error.message);
      return res.status(500).json({ error: { message: `Widget definition "${widget.type}": ${error.message}` } });
    }
    logger.error("Declarative widget %s failed: %s", widget.type, error);
    return res.status(500).json({ error: { message: "Declarative widget failed, see logs" } });
  }
}

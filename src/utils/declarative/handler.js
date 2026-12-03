import buildAuthHeaders from "./auth";
import { DefinitionError, loadDefinition, publicSpec } from "./definition";
import { evaluateExpression } from "./expression";
import { evaluateJsonPath, parseJsonPath } from "./jsonpath";
import { LoginError, getToken, invalidateToken, loginHeaders, needsRelogin } from "./login";
import {
  TemplateError,
  fillBody,
  fillHeaderValue,
  fillPath,
  fillTemplate,
  matchesWhen,
  resolveOptions,
} from "./template";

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
// A request with "host" goes to that fixed https origin instead, which the definition must list in
// "allowedHosts" (checked when the definition is loaded). The service url is then not used for it.
export function buildRequestUrl(base, request, options, allowedHosts = []) {
  const target = request.host ? new URL(request.host) : base;
  // defence in depth if validation were bypassed: a fixed host is https and listed by the definition
  if (request.host && (target.protocol !== "https:" || !(allowedHosts ?? []).includes(target.origin))) {
    throw new TemplateError("request host must be an https origin listed in allowedHosts");
  }
  if (!target) throw new TemplateError('widget option "url" must be an absolute http(s) URL');
  const basePath = request.host ? "" : base.pathname.replace(/\/+$/, "");
  const url = new URL(`${basePath}${fillPath(request.path, options)}`, target.origin);
  if (url.origin !== target.origin) {
    throw new TemplateError("request path must not change the host of the service url");
  }
  Object.entries(request.query ?? {}).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => url.searchParams.append(key, fillTemplate(item, options)));
    } else {
      url.searchParams.set(key, fillTemplate(value, options));
    }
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
async function sendRequest(name, request, base, headers, options, allowedHosts) {
  const url = buildRequestUrl(base, request, options, allowedHosts);
  const params = { method: request.method, headers: { Accept: "application/json", ...headers }, maxRedirects: 0 };
  if (request.body !== undefined) {
    params.body = JSON.stringify(fillBody(request.body, options));
    params.headers["Content-Type"] = "application/json";
  }

  let status;
  let data;
  let responseHeaders;
  try {
    [status, , data, responseHeaders] = await httpProxy(url.toString(), params);
  } catch (error) {
    // httpProxy may reject with [status, error]. Refused redirects (maxRedirects: 0) and most network
    // errors are resolved as HTTP 500 instead and handled below.
    logger.debug("Request %s for %s failed: %s", name, url.origin, error?.[1]?.message ?? error);
    throw new RequestError(`Request "${name}" failed`, 502, url);
  }

  // httpProxy turns network errors, timeouts and refused redirects into an HTTP 500 without response
  // headers. Report them as such, a real HTTP 500 of the service has headers.
  if (status === 500 && responseHeaders === null) {
    throw new RequestError(`Request "${name}" failed (network error, timeout or refused redirect)`, 502, url);
  }

  if (status < 200 || status >= 300) {
    logger.debug("Request %s for %s returned HTTP %d", name, url.origin, status);
    return { status, json: null, url };
  }

  try {
    return { status, json: parseJson(data), url, headers: responseHeaders };
  } catch {
    throw new RequestError(`Request "${name}" did not return JSON`, 502, url);
  }
}

// The first auth block whose "when" condition matches the widget options, or no auth.
export function selectAuth(definition, options) {
  return [definition.auth].flat().find((block) => matchesWhen(block.when, options)) ?? { type: "none" };
}

function evaluateField(field, bySource, options, headersBySource) {
  if (field.expression) {
    return evaluateExpression(field.expression, {
      sources: bySource,
      defaultSource: field.source,
      options,
      headers: headersBySource,
    });
  }
  return evaluateJsonPath(parseJsonPath(field.path), bySource[field.source], options);
}

export async function evaluateDefinition(definition, widgetOptions) {
  const options = resolveOptions(definition.options, widgetOptions);
  const auth = selectAuth(definition, options);
  // The service url is required unless every request (and the login) goes to a fixed host.
  const allRequests = [...Object.values(definition.requests), ...(auth.type === "login" ? [auth.request] : [])];
  const base = !options.url && allRequests.every((request) => request.host) ? null : parseBaseUrl(options.url);
  const active = { ...definition, auth };
  const headers = Object.fromEntries(
    Object.entries(definition.headers).map(([name, value]) => [name, fillHeaderValue(value, options)]),
  );
  Object.assign(headers, buildAuthHeaders(auth, options));

  // Requests with a "when" condition that does not match are skipped, their source stays empty.
  const entries = Object.entries(definition.requests).filter(([, request]) => matchesWhen(request.when, options));
  const runAll = (extraHeaders) =>
    Promise.all(
      entries.map(([name, request]) =>
        sendRequest(name, request, base, { ...headers, ...extraHeaders }, options, definition.allowedHosts),
      ),
    );

  let responses;
  if (auth.type === "login") {
    const sendLogin = (name, request) => sendRequest(name, request, base, headers, options, definition.allowedHosts);
    let { key, token } = await getToken(active, base, options, sendLogin);
    responses = await runAll(loginHeaders(active, options, token));

    if (responses.some((response, i) => needsRelogin(active, entries[i][0], response))) {
      logger.debug("Declarative widget %s: token rejected, logging in again", definition.id);
      invalidateToken(key);
      ({ key, token } = await getToken(active, base, options, sendLogin));
      responses = await runAll(loginHeaders(active, options, token));
    }
  } else {
    responses = await runAll({});
  }

  entries.forEach(([name], i) => {
    const { status, url } = responses[i];
    if (status < 200 || status >= 300) throw new RequestError(`Request "${name}" returned HTTP ${status}`, status, url);
  });
  const bySource = Object.fromEntries(entries.map(([name], i) => [name, responses[i].json]));
  const headersBySource = Object.fromEntries(
    entries.map(([name], i) => [
      name,
      Object.fromEntries(
        Object.entries(responses[i].headers ?? {}).map(([header, value]) => [header.toLowerCase(), value]),
      ),
    ]),
  );

  const values = Object.fromEntries(
    Object.entries(definition.fields).map(([id, field]) => [
      id,
      evaluateField(field, bySource, options, headersBySource),
    ]),
  );

  // Fields with a "showIf" that is false or empty are not shown.
  const hidden = Object.entries(definition.fields)
    .filter(([, field]) => field.showIfExpression)
    .filter(([, field]) => {
      const context = { sources: bySource, defaultSource: field.source, options, headers: headersBySource };
      return !evaluateExpression(field.showIfExpression, context);
    })
    .map(([id]) => id);

  return { spec: publicSpec(definition, options), values, hidden };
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

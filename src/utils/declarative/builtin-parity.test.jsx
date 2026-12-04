// @vitest-environment jsdom

import { readFileSync, readdirSync } from "fs";
import path from "path";

import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { isReply } from "./parity-helpers";

import createMockRes from "test-utils/create-mock-res";
import { renderWithProviders } from "test-utils/render-with-providers";

// Parity between built-in code widgets and their YAML definitions in docs/widgets/declarative. Every
// case in parity-cases/ describes a fake service. The built-in widget runs through the real proxy
// route (mappings, handlers, map functions) and the real component, the YAML definition runs through
// the declarative engine and renderer. Both must send the same requests and render the same blocks.

const { httpProxy, getServiceWidget, useWidgetAPI } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
  useWidgetAPI: vi.fn(),
}));

// The shared test setup renders every formatted value as its bare number. Here the translation function also
// shows the formatting options, so a YAML definition that formats differently (decimals, units, digits) fails.
vi.mock("next-i18next/pages", () => ({
  appWithTranslation: (Component) => Component,
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key, opts, extra) => {
      const named = [opts, extra].find((arg) => arg && typeof arg === "object");
      // labels may use a plain default text as second argument; that is not a formatting option
      if (!key.startsWith("common.") && !named) return key;
      const { value, ...formatOptions } = named ?? {};
      const defined = Object.entries(formatOptions).filter(
        ([name, option]) => option !== undefined && name !== "defaultValue" && name !== "returnObjects",
      );
      const sorted = Object.fromEntries(defined.sort(([a], [b]) => a.localeCompare(b)));
      if (!key.startsWith("common.") && defined.length === 0 && value === undefined) return key;
      return `${key}(${value}${defined.length ? `; ${JSON.stringify(sorted)}` : ""})`;
    },
  }),
}));

vi.mock("utils/logger", () => ({ default: () => ({ debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() }) }));
vi.mock("utils/config/service-helpers", () => ({ default: getServiceWidget }));
vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));
vi.mock("utils/proxy/http", async (importOriginal) => ({ ...(await importOriginal()), httpProxy }));

import cache from "memory-cache";

import { validateDefinition } from "./definition";
import { evaluateDefinition } from "./handler";
import { clearTokenCache } from "./login";

import servicesProxy from "pages/api/services/proxy";
import { loadYaml } from "utils/config/yaml";
import { formatProxyUrl } from "utils/proxy/api-helpers";
import DeclarativeWidget from "widgets/_declarative/component";
import widgets from "widgets/widgets";

const caseModules = import.meta.glob("./parity-cases/*.js", { eager: true });
const componentLoaders = import.meta.glob("/src/widgets/*/component.jsx");
const DEFINITIONS = path.join(process.cwd(), "docs/widgets/declarative");
const OWN_PARITY_TESTS = ["beszel"];
const IGNORED_HEADERS = ["content-type", "accept", "user-agent", "content-length"];

const cases = Object.values(caseModules).map((module) => module.default);

function normalizeBody(body) {
  if (body === undefined || body === null || body === "") return null;
  if (typeof body !== "string") return body;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function describeRequest(url, params) {
  const parsed = new URL(url);
  const query = [...parsed.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  const headers = Object.fromEntries(
    Object.entries(params?.headers ?? {})
      .map(([name, value]) => [name.toLowerCase(), String(value)])
      .filter(([name]) => !IGNORED_HEADERS.includes(name))
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const method = (params?.method ?? "GET").toUpperCase();
  return {
    method,
    url: `${parsed.origin}${parsed.pathname}`,
    query,
    // a body on a GET request is meaningless (some code widgets send "{}"), so it is not compared
    body: method === "GET" ? null : normalizeBody(params?.body),
    headers,
  };
}

function installUpstream(upstream, requests) {
  httpProxy.mockImplementation(async (url, params) => {
    requests.push(describeRequest(url, params));
    const parsed = new URL(url);
    const result = await upstream({
      method: (params?.method ?? "GET").toUpperCase(),
      path: parsed.pathname,
      query: Object.fromEntries(parsed.searchParams.entries()),
      body: normalizeBody(params?.body),
      headers: params?.headers ?? {},
    });
    if (result === undefined) return [404, "application/json", Buffer.from("{}"), {}];
    const { body, status, headers } = isReply(result) ? result : { body: result, status: 200, headers: {} };
    return [status, "application/json", Buffer.from(JSON.stringify(body)), headers];
  });
}

function uniqueRequests(requests) {
  const seen = new Map(requests.map((request) => [JSON.stringify(request), request]));
  return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, request]) => request);
}

function readBlocks(container) {
  return [...container.querySelectorAll(".service-block")].map((block) => ({
    label: block.querySelector(".service-block-label")?.textContent,
    value: block.querySelector(".service-block-value")?.textContent,
  }));
}

function serviceFor(type, widgetOptions, fields) {
  return {
    widget: {
      type,
      service_group: "g",
      service_name: "s",
      index: 0,
      ...widgetOptions,
      ...(fields ? { fields } : {}),
    },
  };
}

// Calls the real proxy route like the browser would, for one useWidgetAPI(endpoint, params) call.
async function callProxy(service, endpoint, params, routeQuery, method = "GET") {
  const url = new URL(formatProxyUrl(service.widget, endpoint, params), "http://homepage.local");
  const res = createMockRes();
  await servicesProxy(
    { method, query: { ...Object.fromEntries(url.searchParams.entries()), ...(routeQuery ?? {}) }, headers: {} },
    res,
  );
  if (res.statusCode >= 400) {
    throw new Error(`code widget request ${endpoint} failed with HTTP ${res.statusCode}: ${JSON.stringify(res.body)}`);
  }
  // the proxy sends raw upstream bytes, the browser parses them as JSON
  const body = Buffer.isBuffer(res.body) || typeof res.body === "string" ? JSON.parse(res.body.toString()) : res.body;
  return { data: body, error: body?.error };
}

async function renderCodeWidget(type, widgetOptions, fieldChunks) {
  const { default: Component } = await componentLoaders[`/src/widgets/${type}/component.jsx`]();
  const results = new Map();

  const mounted = [];
  const renderOnce = (service) => {
    // Some code widgets (stash, unmanic) call the proxy route with fetch instead of useWidgetAPI.
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input), "http://homepage.local");
      const query = Object.fromEntries(url.searchParams.entries());
      delete query.endpoint;
      const result = await callProxy(
        service,
        url.searchParams.get("endpoint") ?? undefined,
        undefined,
        query,
        (init.method ?? "GET").toUpperCase(),
      );
      return { ok: true, status: 200, json: async () => result.data };
    };
    const pending = new Map();
    useWidgetAPI.mockImplementation((widget, endpoint, params) => {
      const key = JSON.stringify([endpoint ?? null, params ?? null]);
      if (endpoint === "" || endpoint === null) return { data: undefined, error: undefined };
      if (results.has(key)) return results.get(key);
      pending.set(key, { endpoint, params });
      return { data: undefined, error: undefined };
    });
    const { container, unmount } = renderWithProviders(<Component service={service} />, {
      settings: { hideErrors: false },
    });
    const blocks = readBlocks(container);
    // keep mounted: fetch-based code widgets update their state after the first render
    mounted.push({ container, unmount });
    return { blocks, pending };
  };

  const service = serviceFor(type, widgetOptions);
  getServiceWidget.mockResolvedValue(service.widget);

  const settle = async (currentService) => {
    for (let pass = 0; pass < 6; pass += 1) {
      const { pending } = renderOnce(currentService);
      // let fetch-based effects of the code widget finish
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });
      if (pending.size === 0 && pass > 0) break;
      for (const [key, { endpoint, params }] of pending) {
        results.set(key, await callProxy(currentService, endpoint, params));
      }
    }
    const blocks = mounted[mounted.length - 1];
    const result = readBlocks(blocks.container);
    mounted.splice(0).forEach((entry) => entry.unmount());
    return result;
  };

  const output = { default: await settle(service) };
  for (const [index, chunk] of fieldChunks.entries()) {
    const withFields = serviceFor(type, widgetOptions, chunk);
    getServiceWidget.mockResolvedValue(withFields.widget);
    output[index] = await settle(withFields);
  }
  return output;
}

function renderYamlWidget(type, widgetOptions, result, fieldChunks) {
  const renderOnce = (service) => {
    useWidgetAPI.mockImplementation(() => ({ data: result, error: undefined }));
    const { container, unmount } = renderWithProviders(<DeclarativeWidget service={service} />, {
      settings: { hideErrors: false },
    });
    const blocks = readBlocks(container);
    unmount();
    return blocks;
  };

  const output = { default: renderOnce(serviceFor(type, widgetOptions)) };
  fieldChunks.forEach((chunk, index) => {
    output[index] = renderOnce(serviceFor(type, widgetOptions, chunk));
  });
  return output;
}

function loadDefinition(type) {
  const file = path.join(DEFINITIONS, `${type}.yaml`);
  return validateDefinition(loadYaml(readFileSync(file, "utf8")), type);
}

function chunk(list, size) {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, index) =>
    list.slice(index * size, (index + 1) * size),
  );
}

const originalFetch = globalThis.fetch;

describe("built-in widgets and their YAML definitions", () => {
  beforeEach(() => {
    globalThis.fetch = originalFetch;
    vi.clearAllMocks();
    cache.clear();
    clearTokenCache();
  });

  it("has exactly one case for every YAML definition of a built-in widget", () => {
    const withCase = cases.map((entry) => entry.type).sort();
    expect(new Set(withCase).size).toBe(withCase.length);
    withCase.forEach((type) => expect(widgets[type], `${type} is not a built-in widget`).toBeTruthy());

    // These examples are not request-for-request copies of the code widget (see beszel-parity.test.js).
    const definitions = readdirSync(DEFINITIONS)
      .filter((file) => file.endsWith(".yaml"))
      .map((file) => file.replace(/\.yaml$/, ""))
      .filter((type) => widgets[type] && !OWN_PARITY_TESTS.includes(type));
    expect(withCase).toEqual(definitions.sort());
  });

  it("gives a reason for every declared deviation", () => {
    cases.forEach((entry) => {
      const deviations = entry.deviations;
      const hasNormalize = Boolean(entry.normalize || (entry.runs ?? []).some((run) => run.normalize));
      if (hasNormalize) {
        const documented =
          typeof deviations?.normalize === "string" ||
          Object.values(deviations?.blocks ?? {}).some((rule) => typeof rule.reason === "string");
        expect(documented, `${entry.type}: normalize needs a reason`).toBe(true);
      }
      if (!deviations) return;
      if (deviations.extraRequests) {
        expect(typeof deviations.extraRequests, `${entry.type}: extraRequests needs a reason`).toBe("string");
      }
      Object.entries(deviations.blocks ?? {}).forEach(([label, rule]) => {
        expect(typeof rule.reason, `${entry.type}: deviation of block "${label}" needs a reason`).toBe("string");
      });
    });
  });

  describe.each(cases.map((entry) => [entry.type, entry]))("%s", (type, entry) => {
    const runs = entry.runs ?? [{ name: "default", widget: entry.widget }];

    it.each(runs.map((run) => [run.name, run]))(
      "renders the same blocks and sends the same requests (%s)",
      async (_, run) => {
        const upstream = run.upstream ?? entry.upstream;
        const definition = loadDefinition(type);
        // a run lists the fields the code widget can show for its options, by default all of them
        const fieldIds = run.fields ?? Object.keys(definition.fields);
        const chunks = chunk(fieldIds, 4);

        const codeRequests = [];
        installUpstream(upstream, codeRequests);
        const codeOutput = await renderCodeWidget(type, run.widget, chunks);

        const yamlRequests = [];
        installUpstream(upstream, yamlRequests);
        const result = await evaluateDefinition(definition, { type, ...run.widget });
        const yamlOutput = renderYamlWidget(type, run.widget, result, chunks);

        expect(codeOutput.default.length, "the code widget rendered no blocks").toBeGreaterThan(0);
        // A case may declare that the definition sends requests the code widget only sends for some
        // selected fields. Then the code widget's requests must be among the definition's requests.
        const deviations = entry.deviations ?? {};
        if (deviations.extraRequests) {
          const yamlKeys = uniqueRequests(yamlRequests).map((request) => JSON.stringify(request));
          uniqueRequests(codeRequests).forEach((request) =>
            expect(yamlKeys, `code widget request ${request.method} ${request.url} is missing`).toContain(
              JSON.stringify(request),
            ),
          );
        } else {
          expect(uniqueRequests(yamlRequests)).toEqual(uniqueRequests(codeRequests));
        }
        // A case may declare outputs that look different but are the same on screen, with its reason.
        const normalize = run.normalize ?? entry.normalize ?? ((value) => value);
        // Tolerated differences of single blocks, each with a reason (see deviations.blocks).
        const blockRules = deviations.blocks ?? {};
        const normalized = (blocks) =>
          blocks.map((block) => {
            const rule = blockRules[block.label];
            if (rule?.ignoreValue) return { ...block, value: "<tolerated>" };
            return { ...block, value: rule?.normalize ? rule.normalize(block.value) : normalize(block.value) };
          });
        expect(normalized(yamlOutput.default)).toEqual(normalized(codeOutput.default));
        chunks.forEach((_, index) => expect(normalized(yamlOutput[index])).toEqual(normalized(codeOutput[index])));
      },
    );
  });
});

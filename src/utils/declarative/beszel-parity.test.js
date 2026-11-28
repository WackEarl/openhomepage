import { readFileSync } from "fs";
import path from "path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

// The declarative Beszel examples must show the same numbers as the built-in Beszel widget, including
// its re-login when PocketBase answers an expired token with an empty list.

const { httpProxy, getServiceWidget, store } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
  store: new Map(),
}));

vi.mock("utils/logger", () => ({ default: () => ({ debug: vi.fn(), error: vi.fn() }) }));
vi.mock("utils/config/service-helpers", () => ({ default: getServiceWidget }));
vi.mock("utils/proxy/http", () => ({ httpProxy }));
vi.mock("memory-cache", () => {
  const cache = { get: (k) => store.get(k), put: (k, v) => store.set(k, v), del: (k) => store.delete(k) };
  return { default: cache, ...cache };
});

import { validateDefinition } from "./definition";
import { evaluateDefinition } from "./handler";
import { clearTokenCache } from "./login";

import { loadYaml } from "utils/config/yaml";
import beszelWidget from "widgets/beszel/widget";

vi.mock("widgets/widgets", () => ({
  default: {
    beszel: {
      api: "{url}/api/{endpoint}",
      mappings: {
        authv1: { endpoint: "admins/auth-with-password" },
        authv2: { endpoint: "collections/_superusers/auth-with-password" },
        systems: { endpoint: "collections/systems/records?page=1&perPage=500&sort=%2Bcreated" },
      },
    },
  },
}));

import beszelProxyHandler from "widgets/beszel/proxy";

function example(file, id) {
  const raw = loadYaml(readFileSync(path.join(process.cwd(), "docs/widgets/declarative", file), "utf8"));
  return validateDefinition(raw, id);
}

const overview = example("beszel.yaml", "beszel");
const single = example("beszel-system.yaml", "beszel-system");

const SYSTEMS = [
  {
    id: "a1",
    name: "nas",
    status: "up",
    info: { cpu: 12.5, mp: 40.1, dp: 70.2, dt: 45.5, la: [0.5, 0.4], u: 3600, v: "0.12.0" },
  },
  { id: "b2", name: "pi", status: "down", info: { cpu: 0, mp: 10, dp: 20, dt: 30, la: [0, 0], u: 0, v: "0.11.0" } },
  { id: "c3", name: "vm", status: "up", info: { cpu: 3, mp: 5, dp: 6, dt: 7, la: [1, 1], u: 60, v: "0.12.0" } },
];

const WIDGET = { type: "beszel", url: "http://beszel.example", username: "me@example.com", password: "pw", version: 2 };

// Minimal PocketBase: superuser login, systems list with perPage and a filter on status or name. An
// unknown token is treated like a guest and gets an empty list, as PocketBase does.
function pocketbase() {
  const valid = new Set();
  let counter = 0;
  const state = { logins: 0, valid };
  httpProxy.mockImplementation(async (rawUrl, params) => {
    const url = new URL(rawUrl);
    if (url.pathname === "/api/collections/_superusers/auth-with-password") {
      state.logins += 1;
      const body = JSON.parse(params.body);
      if (body.identity !== WIDGET.username || body.password !== WIDGET.password) {
        return [400, "application/json", Buffer.from('{"message":"Failed to authenticate."}')];
      }
      counter += 1;
      const token = `tok-${counter}`;
      valid.add(token);
      return [200, "application/json", Buffer.from(JSON.stringify({ token }))];
    }
    if (url.pathname === "/api/collections/systems/records") {
      const token = params.headers.Authorization?.replace("Bearer ", "");
      let items = valid.has(token) ? SYSTEMS : [];
      const filter = url.searchParams.get("filter");
      const match = filter?.match(/^(status|name)='([^']*)'$/);
      if (match) items = items.filter((item) => item[match[1]] === match[2]);
      const perPage = Number(url.searchParams.get("perPage") ?? 30);
      const body = { page: 1, perPage, totalItems: items.length, items: items.slice(0, perPage) };
      return [200, "application/json", Buffer.from(JSON.stringify(body))];
    }
    return [404, "application/json", Buffer.from("{}")];
  });
  return state;
}

async function codeData(widget) {
  getServiceWidget.mockResolvedValue(widget);
  const res = createMockRes();
  // pages/api/services/proxy maps the opaque "systems" endpoint before calling the widget proxy
  const endpoint = beszelWidget.mappings.systems.endpoint;
  await beszelProxyHandler({ query: { group: "g", service: "s", index: "0", endpoint } }, res);
  const body = Buffer.isBuffer(res.body) ? JSON.parse(res.body.toString()) : res.body;
  // the code proxy answers success with res.send() and no explicit status
  return { status: res.statusCode ?? 200, data: body };
}

describe("declarative Beszel examples (parity with widgets/beszel)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.clear();
    clearTokenCache();
  });

  it("matches the overview numbers (systems and up)", async () => {
    pocketbase();
    const { status, data } = await codeData(WIDGET);
    expect(status).toBe(200);

    const { values } = await evaluateDefinition(overview, WIDGET);

    // what the code component shows: totalItems and the number of items with status "up"
    const codeUp = data.items.filter((item) => item.status === "up").length;
    expect(values).toEqual({ systems: data.totalItems, up: codeUp });
    expect(values).toEqual({ systems: 3, up: 2 });
  });

  it("matches a single system selected by name", async () => {
    pocketbase();
    const { data } = await codeData({ ...WIDGET, systemId: "nas" });
    // the code component picks the system by id or name from the list
    const system = data.items.find((item) => item.id === "nas" || item.name === "nas");

    const { values } = await evaluateDefinition(single, { ...WIDGET, type: "beszel-system", systemName: "nas" });

    expect(values).toEqual({
      name: system.name,
      status: system.status,
      cpu: system.info.cpu,
      memory: system.info.mp,
      disk: system.info.dp,
      temp: system.info.dt,
      load: system.info.la[0],
      uptime: system.info.u,
      agent: system.info.v,
    });
    expect(single.defaultFields).toEqual(["name", "status", "cpu", "memory"]);
  });

  it("logs in once, caches the token and logs in again when PocketBase returns an empty list", async () => {
    const state = pocketbase();

    await evaluateDefinition(overview, WIDGET);
    await evaluateDefinition(overview, WIDGET);
    expect(state.logins).toBe(1);

    // token expired: PocketBase now treats it as a guest and returns an empty list
    state.valid.clear();
    const { values } = await evaluateDefinition(overview, WIDGET);
    expect(values).toEqual({ systems: 3, up: 2 });
    expect(state.logins).toBe(2);
  });

  it("fails like the code widget on wrong credentials", async () => {
    pocketbase();
    const wrong = { ...WIDGET, password: "wrong" };

    const code = await codeData(wrong);
    expect(code.status).toBe(400);

    await expect(evaluateDefinition(overview, wrong)).rejects.toMatchObject({ status: 400 });
  });

  it("uses the same labels as the code widget", () => {
    expect(Object.values(overview.fields).map((field) => field.label)).toEqual(["beszel.systems", "beszel.up"]);
    Object.entries(single.fields).forEach(([id, field]) => expect(field.label).toBe(`beszel.${id}`));
  });
});

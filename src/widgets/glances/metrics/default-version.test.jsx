// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";

const { useWidgetAPI } = vi.hoisted(() => ({ useWidgetAPI: vi.fn() }));
vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

import Containers from "./containers";
import Cpu from "./cpu";
import Disk from "./disk";
import Fs from "./fs";
import GPU from "./gpu";
import Info from "./info";
import Memory from "./memory";
import Net from "./net";
import Process from "./process";
import Sensor from "./sensor";

const metrics = [
  ["containers", Containers, "containers", "containers"],
  ["cpu", Cpu, "cpu", "cpu"],
  ["disk", Disk, "disk:sda", "diskio"],
  ["fs", Fs, "fs:/mnt", "fs"],
  ["gpu", GPU, "gpu:gpu0", "gpu"],
  ["info", Info, "info", "system"],
  ["memory", Memory, "memory", "mem"],
  ["net", Net, "net:eth0", "network"],
  ["process", Process, "process", "processlist"],
  ["sensor", Sensor, "sensor:CPU", "sensors"],
];

function requestedEndpoints() {
  return useWidgetAPI.mock.calls.map((call) => call[1]).filter((endpoint) => typeof endpoint === "string");
}

describe("widgets/glances default API version", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWidgetAPI.mockReturnValue({ data: undefined, error: undefined });
  });

  it.each(metrics)("%s uses API version 4 when no version is set", (name, Component, metric, endpoint) => {
    renderWithProviders(<Component service={{ widget: { chart: false, metric } }} />, {
      settings: { hideErrors: false },
    });
    const endpoints = requestedEndpoints();
    expect(endpoints).toContain(`4/${endpoint}`);
    expect(endpoints.some((e) => e.startsWith("3/"))).toBe(false);
  });

  it.each(metrics)("%s still uses API version 3 when version: 3 is set", (name, Component, metric, endpoint) => {
    renderWithProviders(<Component service={{ widget: { chart: false, metric, version: 3 } }} />, {
      settings: { hideErrors: false },
    });
    const endpoints = requestedEndpoints();
    expect(endpoints).toContain(`3/${endpoint}`);
    expect(endpoints.some((e) => e.startsWith("4/"))).toBe(false);
  });
});

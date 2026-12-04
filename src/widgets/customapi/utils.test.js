import { describe, expect, it } from "vitest";

import { formatValue, getColor, getSize, getValue } from "./utils";

const t = (key, { value }) => `${key.replace("common.", "")}:${value}`;

const data = {
  status: "online",
  stats: { cpu: 12.5, change: -1.2, users: ["a", "b"] },
  "dotted.key": 7,
};

describe("widgets/customapi/utils", () => {
  it.each([
    ["the root when no field is set", undefined, data],
    ["a dotted path", "stats.cpu", 12.5],
    ["a literal key containing a dot", "dotted.key", 7],
    ["null for a missing path", "stats.missing", null],
    ["a legacy object path", { stats: "cpu" }, 12.5],
    ["null for a legacy path through a missing key", { missing: "cpu" }, null],
    ["null for an empty legacy path", {}, null],
  ])("getValue returns %s", (_, field, expected) => {
    expect(getValue(field, data)).toEqual(expected);
  });

  it.each([
    [["a", "b", "c"], 3],
    ["abcd", 4],
    [{ a: 1, b: 2 }, 2],
    [null, NaN],
    [5, NaN],
  ])("getSize(%j) is %s", (input, expected) => {
    expect(getSize(input)).toEqual(expected);
  });

  it.each([
    [{}, "raw", "raw"],
    [{ format: "number" }, "42.9", "number:42"],
    [{ format: "float" }, 4.2, "number:4.2"],
    [{ format: "percent", scale: 100 }, 0.25, "percent:25"],
    [{ format: "duration" }, 90, "duration:90"],
    [{ format: "bytes", scale: "1024/1" }, 2, "bytes:2048"],
    [{ format: "bitrate", scale: "/8" }, 800, "bitrate:100"],
    [{ format: "bbytes" }, 5, "bbytes:5"],
    [{ format: "byterate" }, 6, "byterate:6"],
    [{ format: "bibyterate" }, 7, "bibyterate:7"],
    [{ format: "ms" }, 8, "ms:8"],
    [{ format: "date" }, "2026-09-22", "date:2026-09-22"],
    [{ format: "relativeDate" }, "2026-09-22", "relativeDate:2026-09-22"],
    [{ format: "size" }, ["a", "b"], "number:2"],
    [
      {
        remap: [
          { value: 0, to: "Off" },
          { value: 1, to: "On" },
        ],
      },
      1,
      "On",
    ],
    [
      {
        remap: [
          { value: "ok", to: "Healthy" },
          { any: true, to: "Unknown" },
        ],
      },
      "degraded",
      "Unknown",
    ],
    [{ format: "number", prefix: "$", suffix: "USD" }, 10, "$ number:10 USD"],
  ])("formatValue with %j formats %j as %j", (mapping, raw, expected) => {
    expect(formatValue(t, mapping, raw)).toBe(expected);
  });

  it.each([
    ["5/12", "number:5 / number:12"],
    ["1234/5678", "number:1234 / number:5678"],
    ["5 / 12", "number:5 / number:12"],
    ["5/", "5/"],
    ["a/b", "a/b"],
    ["1/2/3", "1/2/3"],
    ["12", "12"],
  ])("formats %j as the fraction %j", (raw, expected) => {
    expect(formatValue(t, { format: "fraction" }, raw)).toBe(expected);
  });

  it("passes binary to the byte formatters", () => {
    const calls = [];
    formatValue(
      (key, options) => calls.push([key, options]),
      { format: "bytes", binary: true, maximumFractionDigits: 1 },
      5,
    );
    expect(calls).toEqual([["common.bytes", { value: 5, maximumFractionDigits: 1, binary: true }]]);
  });

  it("translates the target of a matching remap rule only with translateRemap", () => {
    const translate = (key) => `translated(${key})`;
    const remap = [{ value: "OL", to: "peanut.online" }];
    expect(formatValue(translate, { remap, translateRemap: true }, "OL")).toBe("translated(peanut.online)");
    expect(formatValue(translate, { remap, translateRemap: true }, "other")).toBe("other");
    expect(formatValue(translate, { remap }, "OL")).toBe("peanut.online");
  });

  it("passes decimals and maximumFractionDigits to the formatters that support them", () => {
    const calls = [];
    const recordingT = (key, options) => {
      calls.push([key, options]);
      return "x";
    };
    formatValue(recordingT, { format: "bitrate", decimals: 2 }, 5);
    formatValue(recordingT, { format: "percent", maximumFractionDigits: 1 }, 5);
    formatValue(recordingT, { format: "float", decimals: 1.5 }, 5);
    formatValue(recordingT, { format: "number", decimals: 2 }, 5);
    expect(calls).toEqual([
      ["common.bitrate", { value: 5, decimals: 2 }],
      ["common.percent", { value: 5, maximumFractionDigits: 1 }],
      ["common.number", { value: 5 }],
      ["common.number", { value: 5 }],
    ]);
  });

  it.each([
    ["adaptive", "stats.cpu", "text-emerald-300"],
    ["adaptive", "stats.change", "text-rose-300"],
    ["black", "stats.cpu", "text-black"],
    ["white", "stats.cpu", "text-white"],
    ["theme", "stats.cpu", "text-theme-500"],
    [undefined, "stats.cpu", ""],
  ])("getColor %s for %s is %j", (color, field, expected) => {
    expect(getColor({ additionalField: { field, color } }, data)).toBe(expected);
  });

  it("still applies format after a matching remap rule, like on main", () => {
    // Custom API and mappings without translateRemap: remap, then scale, then format.
    expect(formatValue(t, { remap: [{ value: 1048576, to: 1048576 }], format: "bytes" }, 1048576)).toBe(
      "bytes:1048576",
    );
    expect(formatValue(t, { remap: [{ any: true, to: "0.5" }], format: "percent" }, 99)).toBe("percent:0.5");
    expect(formatValue(t, { remap: [{ value: 2, to: 2 }], format: "bytes", scale: 1024 }, 2)).toBe("bytes:2048");
  });

  it("does not format a remapped value and appends a translated suffix", () => {
    const translate = (key, options) => (options?.value !== undefined ? `${key}(${options.value})` : `t(${key})`);
    const remap = [{ value: "none", to: "widget.none" }];
    expect(formatValue(translate, { remap, translateRemap: true, format: "date" }, "none")).toBe("t(widget.none)");
    expect(formatValue(translate, { format: "number", suffixKey: "evcc.kilowatt" }, 5)).toBe(
      "common.number(5) t(evcc.kilowatt)",
    );
  });

  describe("declarative formats", () => {
    const translate = (key, options) =>
      `${key}${options?.value !== undefined ? `(${options.value})` : ""}${
        options?.number !== undefined ? `(${options.number})` : ""
      }`;

    it("todayTime shows the time for today and date plus time for other days", () => {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 5).toISOString();
      const other = new Date(2020, 0, 2, 10, 5).toISOString();
      const field = { format: "todayTime", language: "en" };
      expect(formatValue(translate, field, today)).toBe(
        new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(new Date(today)),
      );
      expect(formatValue(translate, field, other)).toBe(
        new Intl.DateTimeFormat("en", { month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).format(
          new Date(other),
        ),
      );
      expect(formatValue(translate, field, "not a date")).toBe("not a date");
    });

    it.each([
      [30.5 * 1000, "tailscale.ago(tailscale.seconds(31))"],
      [20.5 * 60 * 1000, "tailscale.ago(tailscale.minutes(21))"],
      [3.5 * 60 * 60 * 1000, "tailscale.ago(tailscale.hours(4))"],
      [3.5 * 24 * 60 * 60 * 1000, "tailscale.ago(tailscale.days(4))"],
      [1000, "tailscale.now"],
    ])("relativeTime with relativeAgo shows the past distance %i", (ms, expected) => {
      const field = { format: "relativeTime", relativePrefix: "tailscale", relativeAgo: true };
      expect(formatValue(translate, field, new Date(Date.now() - ms).toISOString())).toBe(expected);
    });

    it("relativeTime without relativeAgo shows the future distance", () => {
      const field = { format: "relativeTime", relativePrefix: "tailscale" };
      expect(formatValue(translate, field, new Date(Date.now() + 20.5 * 24 * 60 * 60 * 1000).toISOString())).toBe(
        "tailscale.weeks(3)",
      );
    });

    it("numberPercent shows a number and its share of a total", () => {
      const percent = (value) => `percent:${value}`;
      const both = (key, options) => `${key.replace("common.", "")}:${options.value}`;
      expect(formatValue(both, { format: "numberPercent" }, "10/1000")).toBe("number:10 (percent:1)");
      expect(formatValue(percent, { format: "numberPercent" }, "abc")).toBe("abc");
    });
  });
});

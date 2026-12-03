// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";

const { useWidgetAPI } = vi.hoisted(() => ({ useWidgetAPI: vi.fn() }));

vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));
vi.mock("components/services/widget/block", () => ({
  default: ({ field, value, highlightValue }) => (
    <div data-testid={field} data-value={String(value)} data-highlight={String(highlightValue)} />
  ),
}));

import DeclarativeWidget from "./component";

describe("widgets/_declarative/component highlights", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes the raw number as highlight value, so thresholds do not see the formatted text", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        spec: {
          defaultFields: ["latency", "name", "empty"],
          fields: { latency: { format: "ms" }, name: {}, empty: {} },
        },
        values: { latency: 12.5, name: "nas", empty: null },
      },
      error: undefined,
    });

    const { getByTestId } = renderWithProviders(<DeclarativeWidget service={{ widget: { type: "demo" } }} />, {
      settings: {},
    });

    expect(getByTestId("demo.latency").dataset).toMatchObject({ value: "12.5", highlight: "12.5" });
    expect(getByTestId("demo.name").dataset).toMatchObject({ value: "nas", highlight: "undefined" });
    expect(getByTestId("demo.empty").dataset).toMatchObject({ value: "-", highlight: "undefined" });
  });

  it("leaves out the fields the server marks as hidden", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        spec: { defaultFields: ["a", "b", "c"], fields: { a: {}, b: {}, c: {} } },
        values: { a: 1, b: 2, c: 3 },
        hidden: ["b"],
      },
      error: undefined,
    });

    const { queryByTestId } = renderWithProviders(<DeclarativeWidget service={{ widget: { type: "demo" } }} />, {
      settings: {},
    });

    expect(queryByTestId("demo.a")).not.toBeNull();
    expect(queryByTestId("demo.b")).toBeNull();
    expect(queryByTestId("demo.c")).not.toBeNull();
  });
});

// @vitest-environment jsdom

import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";
import { expectBlockValue } from "test-utils/widget-assertions";

const { useWidgetAPI } = vi.hoisted(() => ({ useWidgetAPI: vi.fn() }));

vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));

import DeclarativeWidget from "./component";

const data = {
  spec: {
    defaultFields: ["books", "pages"],
    refreshInterval: 30000,
    fields: {
      shelves: { label: "bookstack.shelves", format: "number" },
      books: { label: "bookstack.books", format: "number" },
      pages: { label: "Pages", suffix: "p" },
      empty: { label: "Empty" },
    },
  },
  values: { shelves: 1, books: 4, pages: 16, empty: null },
};

function render(widget) {
  return renderWithProviders(<DeclarativeWidget service={{ widget: { type: "wiki", ...widget } }} />, {
    settings: { hideErrors: false },
  });
}

describe("widgets/_declarative/component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests the widget without an endpoint and refreshes with the spec interval", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: undefined });
    render({});

    const [widget, endpoint, query, config] = useWidgetAPI.mock.calls[0];
    expect(widget.type).toBe("wiki");
    expect(endpoint).toBeNull();
    expect(query).toBeUndefined();
    expect(config.refreshInterval(data)).toBe(30000);
    expect(config.refreshInterval(undefined)).toBe(10000);
  });

  it("renders placeholders for configured fields while loading", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: undefined });
    const { container } = render({ fields: ["books", "pages"] });

    expect(container.querySelectorAll(".service-block")).toHaveLength(2);
  });

  it("renders the default fields with formatting", () => {
    useWidgetAPI.mockReturnValue({ data, error: undefined });
    const { container } = render({});

    expect(container.querySelectorAll(".service-block")).toHaveLength(2);
    expectBlockValue(container, "bookstack.books", 4);
    expectBlockValue(container, "Pages", "16 p");
    expect(screen.queryByText("bookstack.shelves")).not.toBeInTheDocument();
  });

  it("renders the configured fields and a dash for missing values", () => {
    useWidgetAPI.mockReturnValue({ data, error: undefined });
    const { container } = render({ fields: ["shelves", "empty", "unknown"] });

    expect(container.querySelectorAll(".service-block")).toHaveLength(2);
    expectBlockValue(container, "bookstack.shelves", 1);
    expectBlockValue(container, "Empty", "-");
  });

  it("renders errors", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: { message: "Request failed" } });
    render({});

    expect(screen.getAllByText(/widget\.api_error/).length).toBeGreaterThan(0);
  });
});

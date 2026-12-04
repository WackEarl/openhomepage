// @vitest-environment jsdom

import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";

const { useWidgetAPI } = vi.hoisted(() => ({ useWidgetAPI: vi.fn() }));
vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));

import Component from "./component";

describe("widgets/homebridge field selection", () => {
  it("keeps the status block when fields selects status", () => {
    useWidgetAPI.mockReturnValue({
      data: { status: "ok", updateAvailable: false, plugins: { updatesAvailable: 0 }, childBridges: { total: 0 } },
      error: undefined,
    });
    renderWithProviders(
      <Component service={{ widget: { type: "homebridge", url: "http://x", fields: ["status"] } }} />,
      { settings: { hideErrors: false } },
    );
    expect(screen.getByText("widget.status")).toBeInTheDocument();
    expect(screen.queryByText("homebridge.updates")).not.toBeInTheDocument();
  });
});

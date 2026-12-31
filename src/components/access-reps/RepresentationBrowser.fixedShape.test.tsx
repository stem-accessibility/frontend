// @vitest-environment jsdom
// Saved charts and described images on the shared page and in the editor: each shows the views it
// has, and neither is read as a flowchart.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

// The views reach the API client, which would create a Supabase client; CI has no Supabase settings.
vi.mock("../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
// recharts is ESM-only and the sound player needs the browser's audio; neither matters here.
vi.mock("../../features/charts/components/VisualChart", () => ({ default: () => <div>drawn chart</div> }));
vi.mock("../../features/charts/components/SonificationPlayer", () => ({ SonificationPlayer: () => <div>sound player</div> }));

import RepresentationBrowser from "./RepresentationBrowser";
import FixedShapeView from "../editor/FixedShapeView";
import type { FlowchartData } from "../../types/types";

afterEach(cleanup);

const chartData = {
  dataset: {
    name: "sales.csv",
    columns: ["Month", "Sales"],
    rows: [
      { Month: "Jan", Sales: 3 },
      { Month: "Feb", Sales: 5 },
    ],
  },
  config: {
    preset: "bar",
    categoryColumn: "Month",
    valueColumn: "Sales",
    categoryOrder: "data",
  },
  spec: null,
} as unknown as FlowchartData;

describe("a saved chart", () => {
  it("opens on its summary and offers table, visual chart, navigable chart and sound", async () => {
    render(
      <RepresentationBrowser
        data={chartData}
        diagramType="chart"
        summary="Sales rose from 3 in January to 5 in February."
        shortAlt="Bar chart of monthly sales"
        title="Sales"
      />
    );
    expect(screen.getByText(/Sales rose from 3/)).toBeTruthy();
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Summary", "Alt text", "Table", "Visual chart", "Navigable chart", "Sound"]);
    // It is not read as a flowchart.
    expect(options).not.toContain("Navigable List");
    expect(options).not.toContain("Tactile");
  });

  it("shows its data as a table", async () => {
    render(
      <RepresentationBrowser data={chartData} diagramType="chart" summary="s" shortAlt="a" title="Sales" initialView="table" />
    );
    expect(await screen.findByRole("heading", { name: "Data table" })).toBeTruthy();
    expect(await screen.findByRole("table")).toBeTruthy();
    expect(screen.getByText("Feb")).toBeTruthy();
  });

  it("says so, and keeps the words, when its data is missing", async () => {
    render(
      <RepresentationBrowser data={{} as FlowchartData} diagramType="chart" summary="s" shortAlt="a" initialView="table" />
    );
    expect(await screen.findByText(/data could not be read/i)).toBeTruthy();
  });
});

describe("a described image", () => {
  it("offers only its summary and alt text", async () => {
    render(
      <RepresentationBrowser
        data={{} as FlowchartData}
        diagramType="described"
        summary="A photograph of a red blood cell under a microscope."
        shortAlt="Red blood cell"
      />
    );
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Summary", "Alt text"]);
    expect(screen.getByText(/red blood cell under a microscope/)).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Choose a representation:"), "alt");
    expect(screen.getByRole("heading", { name: "Alt text" })).toBeTruthy();
  });
});

describe("the editor's view of a chart or described image", () => {
  it("says it can't be edited there and links back and to the shared page", () => {
    render(
      <MemoryRouter>
        <FixedShapeView
          type="chart"
          record={{
            flowchart_id: "1",
            json_data: chartData,
            summary: "s",
            short_alt: "a",
            title: "Sales",
            is_published: true,
            public_slug: "abc",
          }}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole("heading", { level: 1, name: "Sales" })).toBeTruthy();
    expect(screen.getByText(/can't be changed here yet/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to my images" }).getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("link", { name: "Open the shared page" }).getAttribute("href")).toBe("/p/abc");
  });
});

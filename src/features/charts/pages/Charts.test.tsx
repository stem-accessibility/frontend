// @vitest-environment jsdom
// Visualizations: a picture from Upload is read here, or data from Create is shown. With neither it goes to Upload.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axe from "axe-core";

vi.mock("../../../lib/api", () => ({ apiFetch: vi.fn(), apiUpload: vi.fn(), publicFetch: vi.fn() }));
vi.mock("../../../lib/guest", () => ({ guestFetch: vi.fn() }));
const auth = vi.hoisted(() => ({
  state: { user: { id: "u" } as { id: string } | null, isLoading: false },
}));
vi.mock("../../../auth/AuthProvider", () => ({ useAuth: () => auth.state }));
vi.mock("../olli/OlliView", () => ({ default: () => null }));
// recharts is an ES module the test runner cannot load, and nothing here looks at the drawing.
vi.mock("../components/VisualChart", () => ({ default: () => null }));

import { apiFetch, apiUpload } from "../../../lib/api";
import { guestFetch } from "../../../lib/guest";
import Charts from "./Charts";

const picture = () => new File([new Uint8Array([137, 80, 78, 71])], "stacked.png", { type: "image/png" });
const dataset = { name: "mine.csv", columns: ["time", "value"], rows: [{ time: 0, value: 1 }, { time: 1, value: 3 }] };

function renderPage(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/charts", state }]}>
      <Routes>
        <Route path="/charts" element={<Charts />} />
        <Route path="/upload" element={<p>upload page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

const result = (over: object = {}) => ({
  status: "done",
  error: null,
  result: {
    dataset: { columns: ["time", "value"], rows: [{ time: 0, value: 1 }, { time: 1, value: 2 }, { time: 2, value: 3 }] },
    config: { preset: "line", title: "Sales" },
    spec: null,
    extractor: "unichart",
    sent_to_ai_model: false,
    values_are_estimated: true,
    warnings: ["The legend was hard to read."],
    ...over,
  },
});

describe("Visualizations page", () => {
  beforeEach(() => {
    auth.state.user = { id: "u" };
    auth.state.isLoading = false;
    URL.createObjectURL = vi.fn(() => "blob:picture");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("with nothing to show, goes to Upload", () => {
    renderPage();
    expect(screen.getByText("upload page")).toBeTruthy();
  });

  it("reads a picture at once with the choice made on Upload: local never allows the AI model", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
    vi.mocked(apiFetch).mockResolvedValue(result());
    renderPage({ file: picture(), choice: "local", title: "Sales" });
    expect(screen.getByRole("heading", { name: "Visualizations" })).toBeTruthy();
    expect((await screen.findByRole("status")).textContent).toMatch(/Processing the chart/);
    await waitFor(() => expect(screen.getByText(/Read 3 rows and 2 columns\. Check them against your picture\./)).toBeTruthy());
    const [path, form] = vi.mocked(apiUpload).mock.calls[0] as [string, FormData];
    expect(path).toBe("/jobs/extract-chart");
    expect(form.get("allow_llm")).toBe("false");
    expect(apiUpload).toHaveBeenCalledTimes(1);
  });

  it("waits for auth resolution before routing extraction to the signed-in endpoint", async () => {
    auth.state.user = null;
    auth.state.isLoading = true;
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
    vi.mocked(apiFetch).mockResolvedValue(result());
    const page = renderPage({ file: picture(), choice: "local", title: "Sales" });

    expect(screen.getByRole("status").textContent).toBe("Checking sign-in.");
    expect(apiUpload).not.toHaveBeenCalled();
    expect(guestFetch).not.toHaveBeenCalled();

    auth.state.user = { id: "u" };
    auth.state.isLoading = false;
    page.rerender(
      <MemoryRouter initialEntries={[{ pathname: "/charts", state: { file: picture(), choice: "local", title: "Sales" } }]}>
        <Routes>
          <Route path="/charts" element={<Charts />} />
          <Route path="/upload" element={<p>upload page</p>} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByText(/Read 3 rows/);
    expect(apiUpload).toHaveBeenCalledTimes(1);
    expect((vi.mocked(apiUpload).mock.calls[0] as [string, FormData])[0]).toBe("/jobs/extract-chart");
    expect(guestFetch).not.toHaveBeenCalled();
  });

  it("routes an auth-resolved guest through the guest extraction endpoint", async () => {
    auth.state.user = null;
    vi.mocked(guestFetch).mockResolvedValue(result().result);
    renderPage({ file: picture(), choice: "local", title: "Sales" });

    await screen.findByText(/Read 3 rows/);
    expect(guestFetch).toHaveBeenCalledTimes(1);
    expect((vi.mocked(guestFetch).mock.calls[0] as [string, RequestInit])[0]).toBe("/guest/extract-chart");
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("with the AI choice from Upload, the AI model may be used", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
    vi.mocked(apiFetch).mockResolvedValue(result());
    renderPage({ file: picture(), choice: "ai" });
    await screen.findByText(/Read 3 rows/);
    expect((vi.mocked(apiUpload).mock.calls[0] as [string, FormData])[1].get("allow_llm")).toBe("true");
  });

  it("shows results in order, the original picture, and the warnings, and asks nothing about how to read", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
    vi.mocked(apiFetch).mockResolvedValue(result());
    renderPage({ file: picture(), choice: "local" });
    await screen.findByText(/Read 3 rows/);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings.indexOf("Visual chart")).toBeLessThan(headings.indexOf("Sonified version"));
    expect(headings.indexOf("Sonified version")).toBeLessThan(headings.indexOf("Data table"));
    expect(headings.indexOf("Data table")).toBeLessThan(headings.indexOf("Permalink"));
    expect(screen.getByRole("img", { name: /stacked\.png/ })).toBeTruthy();
    expect(screen.getByText("The legend was hard to read.")).toBeTruthy();
    expect(screen.queryByText(/How should this chart be read/)).toBeNull();
    const fold = document.querySelector("details.charts-fold") as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(fold.querySelector("summary")?.textContent).toBe("Adjust columns and labels");
  });

  it("a failed read says the reason once, as an alert, with one link to enter the data instead", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
    vi.mocked(apiFetch).mockResolvedValue({ status: "failed", result: null, error: "The built-in chart reader is not available right now." });
    renderPage({ file: picture(), choice: "local" });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The built-in chart reader is not available right now.");
    expect(screen.queryByRole("button", { name: /try again/i })).toBeNull();
    // The one link: to the CSV form, which the message itself points to.
    expect(screen.getByRole("link", { name: "Enter the data as a CSV file" }).getAttribute("href")).toBe("/create");
    expect(screen.queryByText(/not made|waiting for the reading/)).toBeNull();
  });

  it("shows data handed over from Create without reading anything", async () => {
    renderPage({ dataset, preset: "line", title: "Mine" });
    expect(await screen.findByRole("heading", { name: "Data table" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sonified version" })).toBeTruthy();
    expect(apiUpload).not.toHaveBeenCalled();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("has no axe violations with results showing", async () => {
    const { container } = renderPage({ dataset, preset: "line", title: "Mine" });
    await screen.findByRole("heading", { name: "Data table" });
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

// @vitest-environment jsdom
// Visualizations: a picture from Upload is read here, or data from Create is shown. With neither it goes to Upload.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
import { chartCache, graphCache, thumbCache } from "../../../components/dashboard/thumbCache";
import Charts from "./Charts";

const picture = () => new File([new Uint8Array([137, 80, 78, 71])], "stacked.png", { type: "image/png" });
const dataset = { name: "mine.csv", columns: ["time", "value"], rows: [{ time: 0, value: 1 }, { time: 1, value: 3 }] };

function renderPage(state?: unknown, search = "") {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/charts", search, state }]}>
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
    chartCache.clear();
    graphCache.clear();
    thumbCache.clear();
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
    expect(headings.indexOf("Data table")).toBeLessThan(headings.indexOf("Save"));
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

  describe("saving as a STEM image", () => {
    const row = { flowchart_id: "c1", is_published: true, public_slug: "abc123" };

    it("Save creates a chart row with the visibility chosen on Upload, then shows its shared page", async () => {
      vi.mocked(apiFetch).mockResolvedValue(row);
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine", sharing: "public" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      const [path, init] = vi.mocked(apiFetch).mock.calls[0] as [string, { method: string; json: Record<string, unknown> }];
      expect(path).toBe("/flowcharts");
      expect(init.method).toBe("POST");
      expect(init.json.flowchart_type).toBe("chart");
      expect(init.json.sharing).toBe("public");
      expect(init.json.image_data_url).toBeUndefined();
      expect((init.json.json_data as { dataset: unknown }).dataset).toBeTruthy();
      const link = await screen.findByRole("link", { name: /\/p\/abc123$/ });
      expect(link.getAttribute("href")).toContain("/p/abc123");
      expect(screen.getByRole("button", { name: "Update shared page" })).toBeTruthy();
    });

    it("keeps the original picture only when chosen on Upload", async () => {
      vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
      vi.mocked(apiFetch).mockResolvedValueOnce(result()).mockResolvedValue(row);
      const user = userEvent.setup();
      renderPage({ file: picture(), choice: "local", sharing: "link", keepImage: true, imagePublic: true });
      await screen.findByText(/Read 3 rows/);
      await user.click(screen.getByRole("button", { name: "Save" }));
      // Reading the picture is asynchronous, so the save call comes a moment after the click.
      await waitFor(() => expect(vi.mocked(apiFetch).mock.calls.some((c) => c[0] === "/flowcharts")).toBe(true));
      const [, init] = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts") as [string, { json: Record<string, unknown> }];
      expect(String(init.json.image_data_url)).toMatch(/^data:image\/png/);
      expect(init.json.image_public).toBe(true);
    });

    it("a second Save updates the same row", async () => {
      vi.mocked(apiFetch).mockResolvedValue(row);
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      await user.click(await screen.findByRole("button", { name: "Update shared page" }));
      await waitFor(() => expect(vi.mocked(apiFetch).mock.calls.some((c) => c[0] === "/flowcharts/c1")).toBe(true));
      const put = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts/c1") as [string, { method: string }];
      expect(put[1].method).toBe("PUT");
      expect(vi.mocked(apiFetch).mock.calls.filter((c) => c[0] === "/flowcharts").length).toBe(1);
    });

    it("invalidates chart and diagram thumbnail caches after updating", async () => {
      vi.mocked(apiFetch).mockResolvedValue(row);
      chartCache.set("c1", [1, 2]);
      graphCache.set("c1", null);
      thumbCache.set("p:abc123", "old");
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      await user.click(await screen.findByRole("button", { name: "Update shared page" }));
      expect(chartCache.has("c1")).toBe(false);
      expect(graphCache.has("c1")).toBe(false);
      expect(thumbCache.has("c1")).toBe(false);
      expect(thumbCache.has("p:abc123")).toBe(false);
    });

    it("says so when it was changed after saving", async () => {
      vi.mocked(apiFetch).mockResolvedValue(row);
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      await screen.findByText("Saved.");
      await user.click(screen.getByText("Adjust columns and labels"));
      await user.type(screen.getByLabelText(/Chart title/i), "x");
      expect(await screen.findByText(/Changed since saved/)).toBeTruthy();
    });

    it("a failed save shows the server's message as an alert", async () => {
      vi.mocked(apiFetch).mockRejectedValue(new Error("400 BAD REQUEST: The chart can't be saved: no rows"));
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      await screen.findByText("The chart can't be saved: no rows");
      expect(screen.getByText("The chart can't be saved: no rows").getAttribute("role")).toBe("alert");
    });

    it("without an account Save explains instead of calling the server", async () => {
      auth.state.user = null;
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      expect((await screen.findByText("Create an account to save this chart.", { selector: "[role=alert]" })).textContent).toBeTruthy();
      expect(apiFetch).not.toHaveBeenCalled();
    });

    it("?row= opens a saved chart for editing, and Save updates that row", async () => {
      vi.mocked(apiFetch).mockResolvedValueOnce({
        flowchart_id: "c9",
        flowchart_type: "chart",
        title: "Saved one",
        sharing: "link",
        is_published: true,
        public_slug: "zzz",
        json_data: { dataset, config: { timeColumn: "time", valueColumn: "value", preset: "line", title: "Saved one" } },
      });
      vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "c9", is_published: true, public_slug: "zzz" });
      const user = userEvent.setup();
      renderPage(undefined, "?row=c9");
      expect(await screen.findByRole("heading", { name: "Data table" })).toBeTruthy();
      expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe("/get/c9");
      await user.click(screen.getByRole("button", { name: "Update shared page" }));
      expect(vi.mocked(apiFetch).mock.calls[1][0]).toBe("/flowcharts/c9");
    });

    it("Edit data from a saved chart carries the row, and coming back it is still that chart, marked changed", async () => {
      const config = { timeColumn: "time", valueColumn: "value", preset: "line" };
      vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "c9", is_published: true, public_slug: "zzz" });
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine", row: { id: "c9", sharedPath: "/p/zzz" }, config });
      expect(await screen.findByText(/Changed since saved/)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Update shared page" }));
      expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe("/flowcharts/c9");
      expect((vi.mocked(apiFetch).mock.calls[0][1] as { method: string }).method).toBe("PUT");
    });

    it("keeps the saved chart identity when edited data renames the value column", async () => {
      const renamed = {
        name: "renamed.csv",
        columns: ["year", "amount"],
        rows: [{ year: 2025, amount: 10 }, { year: 2026, amount: 20 }],
      };
      const config = { timeColumn: "time", valueColumn: "value", preset: "line" as const };
      vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "c9", is_published: true, public_slug: "zzz" });
      const user = userEvent.setup();
      renderPage({ dataset: renamed, preset: "line", title: "Mine", row: { id: "c9", sharedPath: "/p/zzz" }, config });
      expect(await screen.findByText(/Changed since saved/)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Update shared page" }));
      expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe("/flowcharts/c9");
      const init = vi.mocked(apiFetch).mock.calls[0][1] as { json: { json_data: { config: { valueColumn: string; timeColumn: string } } } };
      expect(init.json.json_data.config.valueColumn).toBe("amount");
      expect(init.json.json_data.config.timeColumn).toBe("year");
    });

    it("before saving, the visibility chosen on Upload shows, can be changed, and is what Save uses", async () => {
      vi.mocked(apiFetch).mockResolvedValue(row);
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine", sharing: "link" });
      const select = (await screen.findByLabelText("Visibility")) as HTMLSelectElement;
      expect(select.value).toBe("link");
      await user.selectOptions(select, "public");
      expect(vi.mocked(apiFetch)).not.toHaveBeenCalled(); // nothing is sent until Save
      expect(await screen.findByText(/It is used when you save/)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(vi.mocked(apiFetch).mock.calls.some((c) => c[0] === "/flowcharts")).toBe(true));
      const post = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts") as [string, { json: { sharing: string } }];
      expect(post[1].json.sharing).toBe("public");
    });

    it("after saving, changing it updates the row at once, and private says only you can see it", async () => {
      vi.mocked(apiFetch)
        .mockResolvedValueOnce(row)
        .mockResolvedValue({ sharing: "private", image_public: false, is_published: false, public_slug: null });
      const user = userEvent.setup();
      renderPage({ dataset, preset: "line", title: "Mine", sharing: "link" });
      await user.click(await screen.findByRole("button", { name: "Save" }));
      await screen.findByText("Saved.", { selector: "span" });
      await user.selectOptions(screen.getByLabelText("Visibility"), "private");
      await waitFor(() => expect(vi.mocked(apiFetch).mock.calls.some((c) => c[0] === "/flowcharts/c1/sharing")).toBe(true));
      const put = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts/c1/sharing") as [string, { method: string; json: unknown }];
      expect(put[1].method).toBe("PUT");
      expect(put[1].json).toEqual({ sharing: "private", image_public: false });
      expect(await screen.findByText("Only you can see it.")).toBeTruthy();
      expect(screen.queryByRole("link", { name: /\/p\/abc123/ })).toBeNull();
    });

    it("a chart opened with ?row= shows the visibility it was saved with, and offers the picture only if one was kept", async () => {
      const config = { timeColumn: "time", valueColumn: "value", preset: "line", title: "S" };
      vi.mocked(apiFetch).mockResolvedValue({
        flowchart_id: "c9",
        flowchart_type: "chart",
        title: "S",
        sharing: "public",
        has_image: true,
        image_public: true,
        is_published: true,
        public_slug: "zzz",
        json_data: { dataset, config },
      });
      renderPage(undefined, "?row=c9");
      expect(((await screen.findByLabelText("Visibility")) as HTMLSelectElement).value).toBe("public");
      expect((screen.getByRole("checkbox", { name: /Show the source image/ }) as HTMLInputElement).checked).toBe(true);
    });

    it("has no axe violations with the visibility control showing", async () => {
      const { container } = renderPage({ dataset, preset: "line", title: "Mine" });
      await screen.findByLabelText("Visibility");
      expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    });

    it("?row= for something that is not a chart says so", async () => {
      vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "x", flowchart_type: "flowchart", json_data: {} });
      renderPage(undefined, "?row=x");
      expect((await screen.findByRole("alert")).textContent).toMatch(/not a chart/);
    });
  });
});

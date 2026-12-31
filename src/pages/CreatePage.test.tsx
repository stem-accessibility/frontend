// @vitest-environment jsdom
// Create: an empty STEM image. Name, type and visibility, then the Markdown editor or the Visual editor;
// a chart opens the chart tool.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import axe from "axe-core";

// A small stand-in for the browser's localStorage (this test environment has none).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
});

vi.mock("../lib/api", () => ({
  apiFetch: vi.fn(),
  apiUpload: vi.fn(),
  publicFetch: vi.fn(),
  pollJob: vi.fn(),
  ApiError: class ApiError extends Error {},
}));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { email: "a@example.org" }, isLoading: false }) }));
vi.mock("../lib/guest", () => ({ guestFetch: vi.fn() }));
import CreatePage from "./CreatePage";

function Where() {
  const loc = useLocation();
  return <p>at {loc.pathname} title={(loc.state as { title?: string } | null)?.title ?? ""}</p>;
}

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={["/create"]}>
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/editor" element={<Where />} />
        <Route path="/charts" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
  store.clear();
});

describe("Create", () => {
  it("offers the text types and a chart, and no picture types", () => {
    renderCreate();
    const type = screen.getByLabelText("Image type") as HTMLSelectElement;
    const labels = Array.from(type.options).map((o) => o.textContent);
    expect(labels).toContain("Flowchart");
    expect(labels).toContain("Array");
    expect(labels).toContain("Chart");
    expect(labels).not.toContain("Logic circuit");
    expect(labels).not.toContain("Automatic");
  });

  it("the Markdown editor opens with the name, type and visibility handed over", async () => {
    const user = userEvent.setup();
    renderCreate();
    await user.type(screen.getByLabelText("Name"), "Sorting");
    await user.selectOptions(screen.getByLabelText("Image type"), "tree");
    await user.click(screen.getByLabelText(/Only me/));
    await user.click(screen.getByRole("button", { name: "Markdown editor" }));
    expect(await screen.findByText(/at \/editor/)).toBeTruthy();
    expect(localStorage.getItem("latestTitle")).toBe("Sorting");
    expect(localStorage.getItem("pendingType")).toBe("tree");
    expect(localStorage.getItem("pendingSharing")).toBe("private");
    expect(localStorage.getItem("editorMode")).toBe("mermaid");
  });

  it("the Visual editor opens empty", async () => {
    const user = userEvent.setup();
    renderCreate();
    await user.type(screen.getByLabelText("Name"), "Sorting");
    await user.click(screen.getByRole("button", { name: "Visual editor" }));
    expect(await screen.findByText(/at \/editor/)).toBeTruthy();
    expect(localStorage.getItem("editorMode")).toBe("create");
  });

  it("without a name the buttons still work: focus goes to Name and says why", async () => {
    const user = userEvent.setup();
    renderCreate();
    const button = screen.getByRole("button", { name: "Markdown editor" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    await user.click(button);
    const name = screen.getByLabelText("Name");
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(name.getAttribute("aria-describedby")!)!.textContent).toMatch(/Enter a name/);
    expect(screen.queryByText(/at \/editor/)).toBeNull();
  });

  it("a chart needs data: a CSV or an example. An example opens Visualizations with it", async () => {
    const user = userEvent.setup();
    renderCreate();
    await user.selectOptions(screen.getByLabelText("Image type"), "chart");
    expect(screen.queryByRole("button", { name: "Markdown editor" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show the chart" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Choose a CSV file or an example/);
    const first = screen.getAllByRole("radio", { name: /\(/ })[0];
    await user.click(first);
    await user.click(screen.getByRole("button", { name: "Show the chart" }));
    expect(await screen.findByText(/at \/charts/)).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = renderCreate();
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

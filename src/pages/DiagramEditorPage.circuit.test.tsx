// @vitest-environment jsdom
// A saved circuit opens in the circuit editor, never in the flowchart canvas (which could
// autosave its projection over the circuit).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import halfAdder from "../components/access-reps/circuit/fixtures/half-adder.json";

vi.mock("../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  apiFetch: vi.fn(),
}));

import { apiFetch } from "../lib/api";
import DiagramEditorPage from "./DiagramEditorPage";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("/editor/:id with a circuit", () => {
  it("opens the circuit editor and never saves through the flowchart editor", async () => {
    // Fake timers, so the test can run past the flowchart editor's 2-second autosave.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(apiFetch).mockImplementation(async (path: string) => {
      if (path === "/get/fc-1") {
        return {
          flowchart_id: "fc-1",
          json_data: halfAdder,
          summary: "## Purpose\nAdds two bits.",
          short_alt: "Half adder.",
          title: "Half adder",
          flowchart_type: "circuit",
          has_image: false,
          sharing: "private",
        };
      }
      return {};
    });
    render(
      <MemoryRouter initialEntries={["/editor/fc-1"]}>
        <Routes>
          <Route path="/editor/:id" element={<DiagramEditorPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Circuit editor" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "STEM image editor" })).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    const writes = vi.mocked(apiFetch).mock.calls.filter(([, init]) => {
      const method = (init as { method?: string } | undefined)?.method;
      return method && method !== "GET";
    });
    expect(writes.map(([p]) => p).filter((p) => p !== "/research-events")).toEqual([]);
  });
});

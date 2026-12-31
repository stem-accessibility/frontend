// @vitest-environment jsdom
// "Edit data" on Visualizations brings the table back to Create, where its values can be corrected.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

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

function Charts() {
  const s = useLocation().state as { dataset?: { rows: Record<string, number>[] } } | null;
  return <p>charts {JSON.stringify(s?.dataset?.rows)}</p>;
}

afterEach(cleanup);

describe("Create with a table from Visualizations", () => {
  it("opens on Chart with the table as editable CSV, and sends the corrected table back", async () => {
    const user = userEvent.setup();
    const dataset = { name: "pic.png", columns: ["time", "value"], rows: [{ time: 0, value: 1 }, { time: 1, value: 2 }] };
    render(
      <MemoryRouter initialEntries={[{ pathname: "/create", state: { dataset, title: "Sales", preset: "line" } }]}>
        <Routes>
          <Route path="/create" element={<CreatePage />} />
          <Route path="/charts" element={<Charts />} />
        </Routes>
      </MemoryRouter>
    );
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Sales");
    const csv = screen.getByLabelText("Data (CSV)") as HTMLTextAreaElement;
    expect(csv.value).toContain("time,value");
    await user.clear(csv);
    await user.click(csv);
    await user.paste("time,value\n0,1\n1,9");
    await user.click(screen.getByRole("button", { name: "Show the chart" }));
    expect((await screen.findByText(/^charts /)).textContent).toContain('"value":9');
  });
});

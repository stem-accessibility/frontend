// @vitest-environment jsdom
// Upload and Create without an account: the same pages; choices that need an account lead to the login page
// with the reason, and one STEM image is kept in this browser.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import axe from "axe-core";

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
  pollJob: vi.fn(),
  ApiError: class ApiError extends Error {
    detail: unknown;
  },
}));
vi.mock("../lib/guest", () => ({ guestFetch: vi.fn() }));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, isLoading: false }) }));

import { guestFetch } from "../lib/guest";
import UploadPage from "./UploadPage";
import CreatePage from "./CreatePage";

function Login() {
  const loc = useLocation();
  return <p>login {loc.search}</p>;
}
function Where() {
  return <p>at {useLocation().pathname}</p>;
}

const png = () => new File([new Uint8Array([137, 80, 78, 71])], "fig.png", { type: "image/png" });

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/create" element={<CreatePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/editor" element={<Where />} />
        <Route path="/charts" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  store.clear();
  vi.mocked(guestFetch).mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Upload without an account", () => {
  it("a slide deck leads to sign up with the reason", async () => {
    const user = userEvent.setup();
    renderAt("/upload");
    await user.click(screen.getByRole("button", { name: "Upload a whole slide deck" }));
    expect((await screen.findByText(/^login /)).textContent).toMatch(/mode=signup.*reason=decks/);
  });

  it("shows the same choices, marks the ones that need an account, and starts with the original discarded", async () => {
    const user = userEvent.setup();
    renderAt("/upload");
    await user.upload(screen.getByLabelText("Picture"), png());
    expect(await screen.findByLabelText(/Public.*needs an account/)).toBeTruthy();
    expect(screen.getByLabelText(/OK to use AI models.*needs an account/)).toBeTruthy();
    expect((screen.getByLabelText(/Discard it after reading/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/Anyone with the link/) as HTMLInputElement).checked).toBe(true);
  });

  it("choosing the AI model and pressing Upload leads to sign up, not to an upload", async () => {
    const user = userEvent.setup();
    renderAt("/upload");
    await user.upload(screen.getByLabelText("Picture"), png());
    await user.type(await screen.findByLabelText("Name"), "My figure");
    await user.click(screen.getByLabelText(/OK to use AI models/));
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect((await screen.findByText(/^login /)).textContent).toMatch(/reason=ai/);
  });

  it("a chart goes to Visualizations with the built-in reader choice", async () => {
    const user = userEvent.setup();
    renderAt("/upload");
    await user.upload(screen.getByLabelText("Picture"), png());
    await user.type(await screen.findByLabelText("Name"), "Sales");
    await user.selectOptions(screen.getByLabelText("Image type"), "chart");
    await user.click(screen.getByLabelText(/Local models only/));
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByText(/at \/charts/)).toBeTruthy();
  });

  it("with a STEM image already kept, says so, with a way to sign up and to open it, and blocks a second", async () => {
    vi.mocked(guestFetch).mockResolvedValue({ flowchart_id: "g1" });
    const user = userEvent.setup();
    renderAt("/upload");
    expect(await screen.findByText(/You already have a STEM image in this browser/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open it" }).getAttribute("href")).toBe("/editor");
    await user.upload(screen.getByLabelText("Picture"), png());
    await user.type(await screen.findByLabelText("Name"), "Second");
    await user.selectOptions(screen.getByLabelText("Image type"), "flowchart");
    await user.click(screen.getByLabelText(/Local models only/));
    await user.click(screen.getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(screen.getAllByText(/You already have a STEM image/).length).toBeGreaterThan(1));
  });

  it("has no axe violations", async () => {
    const user = userEvent.setup();
    const { container } = renderAt("/upload");
    await user.upload(screen.getByLabelText("Picture"), png());
    await screen.findByLabelText("Name");
    expect((await axe.run(container)).violations).toEqual([]);
  });
});

describe("Create without an account", () => {
  it("opens the editor for a link-only image, and sends other visibility choices to sign up", async () => {
    const user = userEvent.setup();
    renderAt("/create");
    await user.type(screen.getByLabelText("Name"), "Mine");
    await user.click(screen.getByRole("button", { name: "Visual editor" }));
    expect(await screen.findByText(/at \/editor/)).toBeTruthy();
  });

  it("choosing Only me and pressing a button leads to sign up with the reason", async () => {
    const user = userEvent.setup();
    renderAt("/create");
    await user.type(screen.getByLabelText("Name"), "Mine");
    await user.click(screen.getByLabelText(/Only me/));
    await user.click(screen.getByRole("button", { name: "Visual editor" }));
    expect((await screen.findByText(/^login /)).textContent).toMatch(/reason=visibility/);
  });
});

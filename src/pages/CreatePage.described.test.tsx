// @vitest-environment jsdom
// Create a plain picture: upload it, write its alt text (and a long description), and save. Nothing is read.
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
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../lib/guest", () => ({ guestFetch: vi.fn() }));
let signedIn = true;
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: signedIn ? { email: "a@example.org" } : null, isLoading: false }),
}));

import { apiFetch } from "../lib/api";
import { guestFetch } from "../lib/guest";
import CreatePage from "./CreatePage";

function Where() {
  const loc = useLocation();
  return <p>at {loc.pathname}{loc.search}</p>;
}

const png = () => new File([new Uint8Array([137, 80, 78, 71])], "cell.png", { type: "image/png" });

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={["/create"]}>
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/flowchart/:id" element={<Where />} />
        <Route path="/login" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  signedIn = true;
  store.clear();
  vi.mocked(guestFetch).mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function chooseDescribed(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Name"), "Red blood cell");
  await user.selectOptions(screen.getByLabelText("Image type"), "described");
}

describe("Create a described image", () => {
  it("shows the picture, alt text and long description fields, and one Save button", async () => {
    const user = userEvent.setup();
    renderCreate();
    await chooseDescribed(user);
    expect(screen.getByRole("button", { name: "Choose a picture" })).toBeTruthy();
    expect(screen.getByLabelText("Alt text")).toBeTruthy();
    expect(screen.getByLabelText(/Long description/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Markdown editor" })).toBeNull();
  });

  it("shows the chosen picture beside the fields, so it can be looked at while writing the alt text", async () => {
    URL.createObjectURL = vi.fn(() => "blob:chosen");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    renderCreate();
    await chooseDescribed(user);
    expect(screen.queryByRole("img")).toBeNull();
    await user.upload(screen.getByLabelText("Picture file"), png());
    const img = (await screen.findByRole("img")) as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("blob:chosen");
    expect(img.closest("figure")?.textContent).toContain("cell.png");
  });

  it("asks for the picture, then the alt text, focusing each, and sends nothing until both are there", async () => {
    const user = userEvent.setup();
    renderCreate();
    await chooseDescribed(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Choose a picture.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Choose a picture" }));
    await user.upload(screen.getByLabelText("Picture file"), png());
    expect(screen.getAllByText("cell.png").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText(/Write the alt text/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Alt text"));
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("saves a described row with the words, the picture and the visibility, then opens its page", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "abc" });
    const user = userEvent.setup();
    renderCreate();
    await chooseDescribed(user);
    await user.upload(screen.getByLabelText("Picture file"), png());
    await user.type(screen.getByLabelText("Alt text"), "A red blood cell.");
    await user.type(screen.getByLabelText(/Long description/), "A round cell with a pale centre.");
    await user.click(screen.getByLabelText(/Show the picture on the shared page/));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/at \/flowchart\/abc/)).toBeTruthy();
    const [path, init] = vi.mocked(apiFetch).mock.calls[0] as [string, { method: string; json: Record<string, unknown> }];
    expect(path).toBe("/flowcharts");
    expect(init.method).toBe("POST");
    expect(init.json).toMatchObject({
      title: "Red blood cell",
      short_alt: "A red blood cell.",
      summary: "A round cell with a pale centre.",
      flowchart_type: "described",
      json_data: {},
      sharing: "link",
      image_public: true,
      image_mime: "image/png",
    });
    expect(String(init.json.image_data_url)).toMatch(/^data:image\/png/);
  });

  it("a failed save says why, as an alert, and keeps everything typed", async () => {
    vi.mocked(apiFetch).mockRejectedValue(new Error("500 SERVER ERROR: The server is busy."));
    const user = userEvent.setup();
    renderCreate();
    await chooseDescribed(user);
    await user.upload(screen.getByLabelText("Picture file"), png());
    await user.type(screen.getByLabelText("Alt text"), "A cell.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/The server is busy/));
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A cell.");
  });

  it("rejects a file that is not a picture", async () => {
    // Skip the chooser's own accept filter so the page's check is what is tested.
    const user = userEvent.setup({ applyAccept: false });
    renderCreate();
    await chooseDescribed(user);
    await user.upload(screen.getByLabelText("Picture file"), new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(screen.getByText(/not a PNG, JPEG or WebP/)).toBeTruthy();
  });

  it("arriving from Upload with a picture and name opens on Described image with both filled in", async () => {
    const file = png();
    render(
      <MemoryRouter initialEntries={[{ pathname: "/create", state: { described: true, file, title: "Lab bench" } }]}>
        <Routes>
          <Route path="/create" element={<CreatePage />} />
        </Routes>
      </MemoryRouter>
    );
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Lab bench");
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("described");
    expect(screen.getAllByText("cell.png").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Choose a different picture" })).toBeTruthy();
  });

  it("without an account, Save leads to sign up with the reason", async () => {
    signedIn = false;
    const user = userEvent.setup();
    renderCreate();
    await chooseDescribed(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByText(/at \/login/)).textContent).toMatch(/reason=described/);
  });

  it("has no axe violations, with an error showing", async () => {
    const user = userEvent.setup();
    const { container } = renderCreate();
    await chooseDescribed(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await axe.run(container)).violations).toEqual([]);
  });
});

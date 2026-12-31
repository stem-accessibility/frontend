// @vitest-environment jsdom
// Upload: a single picture or a slide deck. The basics are asked for in one form, nothing is sent
// before "Upload" is pressed, and one press finds the type (if asked), reads, saves and opens the editor.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useParams } from "react-router-dom";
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
  ApiError: class ApiError extends Error {
    status: number;
    payload: unknown;
    constructor(status: number, message: string, payload: unknown) {
      super(message);
      this.status = status;
      this.payload = payload;
    }
    get detail() {
      return this.message;
    }
  },
}));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../features/circuits/circuits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../features/circuits/circuits")>()),
  getCircuitOptions: vi.fn(),
  startCircuitRead: vi.fn(),
  pollJob: vi.fn(),
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { email: "a@example.org" } }) }));

import { apiFetch, apiUpload, ApiError } from "../lib/api";
import { getCircuitOptions, pollJob, startCircuitRead } from "../features/circuits/circuits";
import UploadPage from "./UploadPage";

const OPTIONS = { available: true, model: "anthropic/claude-haiku-5.5", render: false, types: ["AND"], max_image_bytes: 1000 };
const png = (name = "figure.png", size = 8) => new File([new Uint8Array(size)], name, { type: "image/png" });

function Where() {
  const loc = useLocation();
  const state = loc.state as { title?: string; choice?: string; file?: File } | null;
  return (
    <p>
      at {loc.pathname} title={state?.title ?? ""} choice={state?.choice ?? ""} file={state?.file?.name ?? ""}
    </p>
  );
}
function EditorProbe() {
  return <p>editor {useParams().id}</p>;
}

function renderUpload() {
  return render(
    <MemoryRouter initialEntries={["/upload"]}>
      <Routes>
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/editor/:id" element={<EditorProbe />} />
        <Route path="/editor" element={<Where />} />
        <Route path="/charts" element={<Where />} />
        <Route path="/lecture-decks" element={<Where />} />
        <Route path="/ld" element={<p>long description page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

type U = ReturnType<typeof userEvent.setup>;
const pick = (user: U, file = png()) => user.upload(screen.getByLabelText("Picture"), file);
const uploadButton = () => screen.getByRole("button", { name: "Upload" }) as HTMLButtonElement;

/** A picture chosen, the form filled in. */
async function fill(user: U, o: { name?: string; ai?: "ok" | "local"; type?: string; file?: File } = {}) {
  await pick(user, o.file);
  await user.type(screen.getByLabelText("Name"), o.name ?? "My figure");
  if (o.type) await user.selectOptions(screen.getByLabelText("Image type"), o.type);
  if (o.ai === "ok") await user.click(screen.getByLabelText(/OK to use AI models/));
  if (o.ai === "local") await user.click(screen.getByLabelText(/Local models only/));
}

/** The model says the picture is `kind`. */
function modelSays(kind: string, what = "a picture") {
  vi.mocked(apiUpload).mockResolvedValue({ job_id: 7 });
  vi.mocked(pollJob).mockResolvedValueOnce({ kind, stored_type: kind, what } as never);
}

beforeEach(() => {
  vi.mocked(getCircuitOptions).mockResolvedValue(OPTIONS as never);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.mocked(pollJob).mockReset();
  vi.mocked(apiUpload).mockReset();
  vi.mocked(apiFetch).mockReset();
});

describe("Upload: the two choices", () => {
  it("offers a single image or a slide deck, and says what each takes", () => {
    renderUpload();
    const single = screen.getByRole("button", { name: "Upload a single image" });
    const deck = screen.getByRole("link", { name: "Upload a whole slide deck" });
    expect(document.getElementById(single.getAttribute("aria-describedby")!)!.textContent).toMatch(/PNG, JPEG or WebP/);
    expect(document.getElementById(deck.getAttribute("aria-describedby")!)!.textContent).toMatch(/PDF/);
    expect(deck.getAttribute("href")).toBe("/lecture-decks");
    expect(document.getElementById(deck.getAttribute("aria-describedby")!)!.textContent).toMatch(/link to slides/);
    // Nothing to fill in yet.
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
  });

  it("arriving on the page puts focus on Upload a single image", () => {
    renderUpload();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Upload a single image" }));
  });

  it("each button opens a file chooser, by mouse and by keyboard, and sends nothing", async () => {
    const user = userEvent.setup();
    renderUpload();
    const chooser = screen.getByLabelText("Picture") as HTMLInputElement;
    const opened = vi.spyOn(chooser, "click").mockImplementation(() => undefined);
    await user.click(screen.getByRole("button", { name: "Upload a single image" }));
    screen.getByRole("button", { name: "Upload a single image" }).focus();
    await user.keyboard("{Enter}");
    expect(opened).toHaveBeenCalledTimes(2);
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("the slide deck choice opens the deck page, with no file chooser", async () => {
    const user = userEvent.setup();
    renderUpload();
    expect(screen.queryByLabelText("Slide deck")).toBeNull();
    await user.click(screen.getByRole("link", { name: "Upload a whole slide deck" }));
    expect(await screen.findByText(/at \/lecture-decks/)).toBeTruthy();
  });

  it("rejects a picture type that cannot be read, before anything is sent", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderUpload();
    await user.upload(screen.getByLabelText("Picture"), new File(["x"], "scan.gif", { type: "image/gif" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not a PNG, JPEG or WebP/);
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
  });
});

describe("Upload: the form", () => {
  it("appears after a picture is chosen, focuses Name, and starts with no AI choice and the default visibility", async () => {
    const user = userEvent.setup();
    renderUpload();
    await pick(user, png("adder.png"));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Name")));
    expect(screen.getByText("adder.png")).toBeTruthy();
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("auto");
    expect((screen.getByLabelText(/Anyone with the link/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/OK to use AI models/) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText(/Local models only/) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText(/Keep it privately/) as HTMLInputElement).checked).toBe(true);
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("AI use is a required group, and the notice and footnote are attached to the choices", async () => {
    const user = userEvent.setup();
    renderUpload();
    await pick(user);
    const group = screen.getByRole("radiogroup", { name: "AI use" });
    expect(group.getAttribute("aria-required")).toBe("true");
    const ok = screen.getByLabelText(/OK to use AI models/);
    expect(document.getElementById(ok.getAttribute("aria-describedby")!)!.textContent).toMatch(/zero data[\s\S]*retention[\s\S]*not\s+FERPA approved/);
    const local = screen.getByLabelText(/Local models only/);
    expect(document.getElementById(local.getAttribute("aria-describedby")!)!.textContent).toMatch(/do not use generative AI/);
  });

  it("pressing Upload with nothing filled in lists what is missing, focuses the list, and sends nothing", async () => {
    const user = userEvent.setup();
    renderUpload();
    await pick(user);
    await user.click(uploadButton());
    const heading = await screen.findByRole("heading", { name: "2 things need your attention:" });
    await waitFor(() => expect(document.activeElement).toBe(heading.parentElement));
    expect(within(heading.parentElement!).getAllByRole("link")).toHaveLength(2);
    const name = screen.getByLabelText("Name");
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(name.getAttribute("aria-describedby")!)!.textContent).toMatch(/Enter a name/);
    expect(screen.getByRole("radiogroup", { name: "AI use" }).getAttribute("aria-invalid")).toBe("true");
    await user.click(within(heading.parentElement!).getAllByRole("link")[0]);
    expect(document.activeElement).toBe(name);
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("'Show it on the shared page' stays in the list but says why it is off when only you can see it", async () => {
    const user = userEvent.setup();
    renderUpload();
    await pick(user);
    await user.click(screen.getByLabelText(/Only me/));
    const show = screen.getByLabelText(/Show it on the shared page/);
    expect(show.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(show.getAttribute("aria-describedby")!)!.textContent).toMatch(/public or has a link/);
    await user.click(show);
    expect((show as HTMLInputElement).checked).toBe(false);
    await user.click(screen.getByLabelText(/Anyone with the link/));
    expect(show.getAttribute("aria-disabled")).toBeNull();
    await user.click(show);
    expect((show as HTMLInputElement).checked).toBe(true);
  });

  it("with local models only, Automatic needs a chosen type, and a circuit cannot be read", async () => {
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "local" });
    expect(screen.getByText(/with local models only, choose the type yourself/)).toBeTruthy();
    await user.click(uploadButton());
    expect(await screen.findByRole("link", { name: /Finding the type needs an AI model/ })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Image type"), "circuit");
    await user.click(uploadButton());
    expect(await screen.findByRole("link", { name: /A circuit can only be read with an AI model/ })).toBeTruthy();
    expect(apiUpload).not.toHaveBeenCalled();
  });
});

describe("Upload: one press", () => {
  it("finds the type (with allow_llm), reads a flowchart, saves it, and opens the editor", async () => {
    modelSays("flowchart", "boxes and arrows");
    vi.mocked(pollJob).mockResolvedValueOnce({ mermaid_json: { nodes: [{ id: "a" }], edges: [] }, image_mime: "image/png" } as never);
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "f1" });
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok" });
    await user.click(uploadButton());

    expect(await screen.findByText("editor f1")).toBeTruthy();
    const calls = vi.mocked(apiUpload).mock.calls as [string, FormData][];
    expect(calls[0][0]).toBe("/jobs/classify-image");
    expect(calls[0][1].get("allow_llm")).toBe("true");
    expect(calls[1][0]).toBe("/jobs/process-upload");
    const saved = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts")![1] as { json: Record<string, unknown> };
    expect(saved.json.flowchart_type).toBe("flowchart");
    expect(saved.json.title).toBe("My figure");
    expect(saved.json.sharing).toBe("link");
    expect(saved.json.image_data_url).toBeTruthy(); // kept privately
    expect(saved.json.image_public).toBe(false);
  });

  it("a type chosen by hand is not looked up, and discarding the original saves no picture", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 7 });
    vi.mocked(pollJob).mockResolvedValueOnce({ mermaid_json: { nodes: [], edges: [] } } as never);
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "f2" });
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok", type: "tree" });
    await user.click(screen.getByLabelText(/Discard it after reading/));
    await user.click(uploadButton());

    expect(await screen.findByText("editor f2")).toBeTruthy();
    const paths = (vi.mocked(apiUpload).mock.calls as [string, FormData][]).map((c) => c[0]);
    expect(paths).toEqual(["/jobs/process-upload"]);
    const saved = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts")![1] as { json: Record<string, unknown> };
    expect(saved.json.flowchart_type).toBe("tree");
    expect(saved.json.image_data_url).toBeUndefined();
    expect(saved.json.image_public).toBe(false);
  });

  it("showing the original on the shared page is sent as image_public", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 7 });
    vi.mocked(pollJob).mockResolvedValueOnce({ mermaid_json: { nodes: [], edges: [] } } as never);
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "f3" });
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok", type: "flowchart" });
    await user.click(screen.getByLabelText(/Show it on the shared page/));
    await user.click(uploadButton());
    await screen.findByText("editor f3");
    const saved = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts")![1] as { json: Record<string, unknown> };
    expect(saved.json.image_public).toBe(true);
  });

  it("a circuit is read, saved as a circuit, and the editor opens", async () => {
    vi.mocked(startCircuitRead).mockResolvedValue(9);
    modelSays("circuit", "a full adder");
    vi.mocked(pollJob).mockResolvedValueOnce({
      json_data: { circuit: { netlist: { gates: [{ id: "g" }] } } },
      summary: "s",
      short_alt: "a",
      warnings: [],
    } as never);
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "c1" });
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok" });
    await user.click(uploadButton());
    expect(await screen.findByText("editor c1")).toBeTruthy();
    const saved = vi.mocked(apiFetch).mock.calls.find((c) => c[0] === "/flowcharts")![1] as { json: Record<string, unknown> };
    expect(saved.json.flowchart_type).toBe("circuit");
  });

  it("a chart goes to the chart tool with the name, the picture and the AI choice", async () => {
    modelSays("chart");
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok" });
    await user.click(uploadButton());
    expect(await screen.findByText(/at \/charts title=My figure choice=ai file=figure\.png/)).toBeTruthy();
  });

  it("with local models only a chart goes to the chart tool with choice=local, and nothing is sent to an AI model", async () => {
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "local", type: "chart" });
    await user.click(uploadButton());
    expect(await screen.findByText(/choice=local/)).toBeTruthy();
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("with local models only a flowchart opens the editor empty, to be filled in by hand", async () => {
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "local", type: "flowchart" });
    await user.click(uploadButton());
    expect(await screen.findByText(/at \/editor/)).toBeTruthy();
    expect(apiUpload).not.toHaveBeenCalled();
    expect(localStorage.getItem("latestTitle")).toBe("My figure");
  });

  it("another kind of picture is described: it says so and links to Create with the picture and name", async () => {
    modelSays("photograph", "a lab bench");
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok" });
    await user.click(uploadButton());
    await screen.findByText(/Found: Described image/);
    expect(screen.getByRole("link", { name: "Write the alt text and description" }).getAttribute("href")).toBe("/create");
  });

  it("shows one status line while it works, announced once", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 7 });
    vi.mocked(pollJob).mockReturnValue(new Promise(() => undefined) as never);
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok" });
    await user.click(uploadButton());
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Looking at figure.png…"));
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("a failed look-up is the type menu's error, focus goes there, and choosing a type then reads the same picture", async () => {
    vi.mocked(apiUpload).mockRejectedValueOnce(new ApiError(503, "The AI model is not available right now.", null));
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok" });
    await user.click(uploadButton());

    const type = screen.getByLabelText("Image type");
    await waitFor(() => expect(document.activeElement).toBe(type));
    expect(type.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(type.getAttribute("aria-describedby")!.split(" ")[0])!.textContent).toMatch(
      /not available right now\. Select an image type\./
    );
    expect(screen.queryByRole("alert")).toBeNull();

    vi.mocked(apiUpload).mockResolvedValue({ job_id: 8 });
    vi.mocked(pollJob).mockResolvedValueOnce({ mermaid_json: { nodes: [], edges: [] } } as never);
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "f4" });
    await user.selectOptions(type, "flowchart");
    await user.click(uploadButton());
    expect(await screen.findByText("editor f4")).toBeTruthy();
    expect((screen.queryByText(/not available right now/))).toBeNull();
  });

  it("a read that fails shows the reason as an alert and keeps the form", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 7 });
    vi.mocked(pollJob).mockRejectedValueOnce(new Error("This picture doesn't look like a flowchart."));
    const user = userEvent.setup();
    renderUpload();
    await fill(user, { ai: "ok", type: "flowchart" });
    await user.click(uploadButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/doesn't look like a flowchart/);
    expect(screen.getByLabelText("Name")).toBeTruthy();
  });
});

describe("Upload: accessibility checks", () => {
  it("has no axe violations on the two choices, the form, and the form with problems", async () => {
    const user = userEvent.setup();
    const { container } = renderUpload();
    expect((await axe.run(container)).violations.map((v) => v.id)).toEqual([]);
    await pick(user);
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    await user.click(uploadButton());
    await screen.findByRole("heading", { name: /need your attention/ });
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

void fireEvent;

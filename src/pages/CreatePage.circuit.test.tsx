// @vitest-environment jsdom
// The circuit branch of /create: offered only to someone signed in when the server can read
// circuits; a picture is read, saved as a circuit STEM image, and the editor opens.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useParams } from "react-router-dom";

vi.mock("../lib/api", () => ({
  apiFetch: vi.fn(),
  apiUpload: vi.fn(),
  publicFetch: vi.fn(),
  ApiError: class ApiError extends Error {},
}));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../services/circuits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/circuits")>()),
  getCircuitOptions: vi.fn(),
  startCircuitRead: vi.fn(),
  pollJob: vi.fn(),
}));
let signedIn = true;
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: signedIn ? { email: "a@example.org" } : null }),
}));

import { apiFetch, publicFetch } from "../lib/api";
import { getCircuitOptions, pollJob, startCircuitRead } from "../services/circuits";
import CreatePage from "./CreatePage";

const OPTIONS = {
  available: true,
  model: "anthropic/claude-haiku-5.5",
  render: false,
  types: ["AND", "OR"],
  max_image_bytes: 1000,
};

function EditorProbe() {
  const { id } = useParams();
  const { state } = useLocation() as { state: { circuitWarnings?: string[] } | null };
  return (
    <p>
      editor {id} warnings={state?.circuitWarnings?.length ?? 0}
    </p>
  );
}

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={["/create"]}>
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/editor/:id" element={<EditorProbe />} />
      </Routes>
    </MemoryRouter>
  );
}

const png = (size = 4) => new File([new Uint8Array(size)], "adder.png", { type: "image/png" });

beforeEach(() => {
  signedIn = true;
  vi.mocked(publicFetch).mockResolvedValue({ local: true, llm: false, mode: "unichart" });
  vi.mocked(getCircuitOptions).mockResolvedValue(OPTIONS as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("/create: Logic circuit", () => {
  it("is offered when signed in and the server can read circuits, with no text editors", async () => {
    const user = userEvent.setup();
    renderCreate();
    const option = await screen.findByRole("option", { name: "Logic circuit" });
    expect(option).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Image type"), "circuit");
    await user.type(screen.getByLabelText("Name"), "Half adder");
    expect(screen.queryByRole("button", { name: "Markdown editor" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Visual editor" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Upload image" }));
    expect(screen.getByText(/Anthropic’s Claude Haiku 5\.5, through OpenRouter/)).toBeTruthy();
  });

  it("is not offered to a guest, and the server is not asked", async () => {
    signedIn = false;
    renderCreate();
    await screen.findByRole("option", { name: "Chart" });
    expect(screen.queryByRole("option", { name: "Logic circuit" })).toBeNull();
    expect(getCircuitOptions).not.toHaveBeenCalled();
  });

  it("is not offered when the server can't read circuits", async () => {
    vi.mocked(getCircuitOptions).mockResolvedValue({ ...OPTIONS, available: false } as never);
    renderCreate();
    await waitFor(() => expect(getCircuitOptions).toHaveBeenCalled());
    expect(screen.queryByRole("option", { name: "Logic circuit" })).toBeNull();
  });

  it("reads the picture, saves a circuit STEM image and opens the editor", async () => {
    vi.mocked(startCircuitRead).mockResolvedValue(7);
    vi.mocked(pollJob).mockResolvedValue({
      json_data: { nodes: [], edges: [], circuit: { netlist: { gates: [{}, {}] } } },
      title: "Half adder",
      short_alt: "Half adder: XOR and AND gates.",
      summary: "## Purpose\nAdds two bits.",
      long_description_sections: {},
      warnings: ["G2 has one input"],
    });
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "fc-1" });
    const user = userEvent.setup();
    renderCreate();
    await screen.findByRole("option", { name: "Logic circuit" });
    await user.selectOptions(screen.getByLabelText("Image type"), "circuit");
    await user.type(screen.getByLabelText("Name"), "Half adder");
    await user.click(screen.getByRole("button", { name: "Upload image" }));
    await user.upload(screen.getByLabelText("Picture of a logic circuit"), png());
    await user.click(screen.getByRole("button", { name: "Read the circuit" }));

    expect(await screen.findByText("editor fc-1 warnings=1")).toBeTruthy();
    expect(startCircuitRead).toHaveBeenCalledTimes(1);
    const [path, init] = vi.mocked(apiFetch).mock.calls.find(([p]) => p === "/flowcharts")!;
    expect(path).toBe("/flowcharts");
    const body = (init as { json: Record<string, unknown> }).json;
    expect(body.flowchart_type).toBe("circuit");
    expect(body.title).toBe("Half adder");
    expect(body.short_alt).toBe("Half adder: XOR and AND gates.");
    expect(body.summary).toBe("## Purpose\nAdds two bits.");
    expect(String(body.image_data_url)).toMatch(/^data:image\/png;base64,/);
    expect(body.image_public).toBe(false);
  });

  it("drops a read that finishes after the page was left: nothing is saved and nobody is moved", async () => {
    vi.mocked(startCircuitRead).mockResolvedValue(7);
    let finish: (v: unknown) => void = () => undefined;
    vi.mocked(pollJob).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    vi.mocked(apiFetch).mockResolvedValue({ flowchart_id: "fc-1" });
    const user = userEvent.setup();
    const { unmount } = renderCreate();
    await screen.findByRole("option", { name: "Logic circuit" });
    await user.selectOptions(screen.getByLabelText("Image type"), "circuit");
    await user.type(screen.getByLabelText("Name"), "Half adder");
    await user.click(screen.getByRole("button", { name: "Upload image" }));
    await user.upload(screen.getByLabelText("Picture of a logic circuit"), png());
    await user.click(screen.getByRole("button", { name: "Read the circuit" }));
    await waitFor(() => expect(pollJob).toHaveBeenCalled());

    const { signal } = vi.mocked(pollJob).mock.calls[0][1] as { signal: AbortSignal };
    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
    finish({ json_data: { circuit: { netlist: { gates: [] } } }, summary: "", short_alt: "", warnings: [] });
    await new Promise((r) => setTimeout(r, 0));
    expect(vi.mocked(apiFetch).mock.calls.some(([p]) => p === "/flowcharts")).toBe(false);
  });

  it("refuses a picture over the size limit before sending it", async () => {
    const user = userEvent.setup();
    renderCreate();
    await screen.findByRole("option", { name: "Logic circuit" });
    await user.selectOptions(screen.getByLabelText("Image type"), "circuit");
    await user.type(screen.getByLabelText("Name"), "Big");
    await user.click(screen.getByRole("button", { name: "Upload image" }));
    await user.upload(screen.getByLabelText("Picture of a logic circuit"), png(5000));
    expect(screen.getByRole("alert").textContent).toMatch(/can be up to/);
    expect((screen.getByRole("button", { name: "Read the circuit" }) as HTMLButtonElement).disabled).toBe(true);
    expect(startCircuitRead).not.toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
// "Find it for me" on /create: a picture is chosen, the person agrees by pressing a button, the model
// says what it is, and the page goes on as if the type had been chosen. Nothing is sent before the
// button is pressed, and the agreement is asked again for every picture.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axe from "axe-core";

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
  pollJob: vi.fn(),
}));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { email: "a@example.org" } }) }));

import { apiUpload, publicFetch, ApiError } from "../lib/api";
import { getCircuitOptions, pollJob } from "../features/circuits/circuits";
import CreatePage from "./CreatePage";

const OPTIONS = { available: true, model: "anthropic/claude-haiku-5.5", render: false, types: ["AND"], max_image_bytes: 1_000_000 };
const png = (name = "figure.png") => new File([new Uint8Array(8)], name, { type: "image/png" });

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={["/create"]}>
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/ld" element={<p>long description page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

/** The model says the picture is `kind`. */
function modelSays(kind: string, what = "a picture") {
  vi.mocked(apiUpload).mockResolvedValue({ job_id: 7 });
  vi.mocked(pollJob).mockResolvedValue({ kind, stored_type: kind, what } as never);
}

async function nameIt(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Name"), "My figure");
}

async function openFinder(user: ReturnType<typeof userEvent.setup>) {
  await nameIt(user);
  await user.click(screen.getByRole("button", { name: "Upload a picture" }));
}

async function chooseAndFind(user: ReturnType<typeof userEvent.setup>, file = png()) {
  await user.upload(screen.getByLabelText("Picture"), file);
  await user.click(screen.getByRole("button", { name: "Find the type" }));
}

beforeEach(() => {
  vi.mocked(publicFetch).mockResolvedValue({ local: true, llm: false, mode: "unichart" });
  vi.mocked(getCircuitOptions).mockResolvedValue(OPTIONS as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("/create: find it for me", () => {
  it("starts on 'Find it for me', offers no text editor yet, and needs a name first", async () => {
    const user = userEvent.setup();
    renderCreate();
    const type = screen.getByLabelText("Image type") as HTMLSelectElement;
    expect(type.value).toBe("auto");
    expect(screen.queryByRole("button", { name: "Markdown editor" })).toBeNull();
    const upload = screen.getByRole("button", { name: "Upload a picture" }) as HTMLButtonElement;
    expect(upload.disabled).toBe(true);
    await nameIt(user);
    expect(upload.disabled).toBe(false);
  });

  it("sends nothing until the button is pressed, and says where the picture goes", async () => {
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await user.upload(screen.getByLabelText("Picture"), png());
    expect(apiUpload).not.toHaveBeenCalled();
    expect(screen.getByText(/we send the picture to an AI model, through OpenRouter/)).toBeTruthy();
    expect(screen.getByText(/zero data retention/)).toBeTruthy();
    expect(screen.getByText(/asked again for every picture/)).toBeTruthy();
  });

  it("agrees by pressing the button: the picture goes to the finder with allow_llm", async () => {
    modelSays("circuit", "a hand-drawn full adder");
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);

    await waitFor(() => expect(apiUpload).toHaveBeenCalledTimes(1));
    const [path, form] = vi.mocked(apiUpload).mock.calls[0] as [string, FormData];
    expect(path).toBe("/jobs/classify-image");
    expect(form.get("allow_llm")).toBe("true");
    expect((form.get("file") as File).name).toBe("figure.png");
  });

  it("a circuit goes on to the circuit panel with the picture already chosen, and sends nothing more", async () => {
    modelSays("circuit", "a hand-drawn full adder");
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);

    await waitFor(() => expect(screen.getByText(/Found: Logic circuit/)).toBeTruthy());
    expect(screen.getByText(/a hand-drawn full adder/)).toBeTruthy();
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("circuit");
    expect(screen.getByRole("button", { name: "Read the circuit" })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("figure.png")).toBeTruthy());
    expect((screen.getByRole("button", { name: "Read the circuit" }) as HTMLButtonElement).disabled).toBe(false);
    expect(apiUpload).toHaveBeenCalledTimes(1); // only the finder so far
  });

  it("a flowchart goes on to the image panel with its own notice, and sends nothing more", async () => {
    modelSays("flowchart", "boxes and arrows");
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);

    await waitFor(() => expect(screen.getByText(/Found: Flowchart/)).toBeTruthy());
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("flowchart");
    expect(screen.getByText(/Google\s+Cloud Vision/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create from image" })).toBeTruthy();
    expect(apiUpload).toHaveBeenCalledTimes(1);
  });

  it("a chart goes on to the chart panel with the picture chosen", async () => {
    modelSays("chart", "a bar chart");
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);

    await waitFor(() => expect(screen.getByText(/Found: Chart/)).toBeTruthy());
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("chart");
    expect(screen.getByText("figure.png")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Extract/ })).toBeTruthy();
  });

  it("another kind of picture is described: it says so, links to the long description page, and offers no read", async () => {
    modelSays("photograph", "a lab bench");
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);

    await waitFor(() => expect(screen.getByText(/Found: Described image/)).toBeTruthy());
    expect(screen.getByRole("link", { name: "the long description page" }).getAttribute("href")).toBe("/ld");
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("auto");
    expect(screen.queryByRole("button", { name: /Create from image|Read the circuit|Extract/ })).toBeNull();
  });

  it("asks again for every picture: choosing 'find it for me' again and pressing the button sends again", async () => {
    modelSays("flowchart");
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);
    await waitFor(() => expect(screen.getByText(/Found: Flowchart/)).toBeTruthy());

    await user.selectOptions(screen.getByLabelText("Image type"), "auto");
    await user.click(screen.getByRole("button", { name: "Upload a picture" }));
    // The agreement is not remembered: the notice and the button are there again.
    expect(screen.getByText(/asked again for every picture/)).toBeTruthy();
    await chooseAndFind(user, png("second.png"));
    await waitFor(() => expect(apiUpload).toHaveBeenCalledTimes(2));
    const second = vi.mocked(apiUpload).mock.calls[1] as [string, FormData];
    expect(second[1].get("allow_llm")).toBe("true");
    expect((second[1].get("file") as File).name).toBe("second.png");
  });

  it("shows the server's reason when the picture cannot be looked at, and lets the person choose the type", async () => {
    vi.mocked(apiUpload).mockRejectedValue(new ApiError(503, "The AI model is not available right now. Choose the type yourself.", null));
    const user = userEvent.setup();
    renderCreate();
    await openFinder(user);
    await chooseAndFind(user);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Choose the type yourself/);
    await user.click(screen.getByRole("button", { name: "Choose the type myself" }));
    expect((screen.getByLabelText("Image type") as HTMLSelectElement).value).toBe("flowchart");
    expect(screen.getByRole("button", { name: "Markdown editor" })).toBeTruthy();
  });

  it("rejects a picture type the finder cannot look at, before anything is sent", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderCreate();
    await openFinder(user);
    await user.upload(screen.getByLabelText("Picture"), new File(["x"], "scan.gif", { type: "image/gif" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not a PNG, JPEG or WebP/);
    expect((screen.getByRole("button", { name: "Find the type" }) as HTMLButtonElement).disabled).toBe(true);
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("has no accessibility violations with the finder open, and after a type is found", async () => {
    modelSays("flowchart");
    const user = userEvent.setup();
    const { container } = renderCreate();
    await openFinder(user);
    const open = await axe.run(container);
    expect(open.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    await chooseAndFind(user);
    await waitFor(() => expect(screen.getByText(/Found: Flowchart/)).toBeTruthy());
    const found = await axe.run(container);
    expect(found.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    expect(within(container).getAllByRole("status").length).toBeGreaterThan(0);
  });
});

// @vitest-environment jsdom
// "Write it for me" on the described-image form: the agreement, the one call, filling the fields without
// overwriting the person's words, and what is said when it fails.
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
  ApiError: class ApiError extends Error {
    detail = "";
  },
}));
vi.mock("../features/circuits/circuits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../features/circuits/circuits")>()),
  pollJob: vi.fn(),
}));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../lib/guest", () => ({ guestFetch: vi.fn() }));
let signedIn = true;
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ user: signedIn ? { email: "a@example.org" } : null, isLoading: false }),
}));

import { ApiError, apiUpload } from "../lib/api";
import { pollJob } from "../features/circuits/circuits";
import { guestFetch } from "../lib/guest";
import CreatePage from "./CreatePage";

function Where() {
  const loc = useLocation();
  return <p>at {loc.pathname}{loc.search}</p>;
}

const png = () => new File([new Uint8Array([137, 80, 78, 71])], "cell.png", { type: "image/png" });
const WRITTEN = { short_alt: "A red blood cell.", summary: "A round cell with a pale centre." };

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={["/create"]}>
      <Routes>
        <Route path="/create" element={<CreatePage />} />
        <Route path="/login" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

async function ready(user: ReturnType<typeof userEvent.setup>, withPicture = true) {
  await user.type(screen.getByLabelText("Name"), "Red blood cell");
  await user.selectOptions(screen.getByLabelText("Image type"), "described");
  if (withPicture) await user.upload(screen.getByLabelText("Picture file"), png());
}

const writeButton = () => screen.getByRole("button", { name: "Write it for me" });

beforeEach(() => {
  signedIn = true;
  store.clear();
  vi.mocked(guestFetch).mockResolvedValue(null);
  vi.mocked(apiUpload).mockResolvedValue({ job_id: 5 });
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Write it for me", () => {
  it("is explained by a sentence about where the picture goes, which describes the button", async () => {
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    const note = document.getElementById(writeButton().getAttribute("aria-describedby")!)!;
    expect(note.textContent).toMatch(/sends your picture to an AI model[\s\S]*zero data retention[\s\S]*not FERPA approved/);
    expect(apiUpload).not.toHaveBeenCalled(); // nothing is sent until it is pressed
  });

  it("asks for a picture first, focusing the picture button, and sends nothing", async () => {
    const user = userEvent.setup();
    renderCreate();
    await ready(user, false);
    await user.click(writeButton());
    expect(screen.getByText("Choose a picture first.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Choose a picture" }));
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("sends the picture with the agreement, fills both fields, says so once, and moves to Alt text", async () => {
    vi.mocked(pollJob).mockResolvedValue(WRITTEN as never);
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.click(writeButton());
    await waitFor(() => expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe(WRITTEN.short_alt));
    expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe(WRITTEN.summary);
    const [path, form] = vi.mocked(apiUpload).mock.calls[0] as [string, FormData];
    expect(path).toBe("/jobs/describe-image");
    expect(form.get("allow_llm")).toBe("true");
    expect((form.get("file") as File).name).toBe("cell.png");
    expect(screen.getByRole("status").textContent).toBe("Written. Check it against your picture, then Save.");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Alt text")));
    // It only fills the form: nothing is saved.
    expect(vi.mocked(apiUpload)).toHaveBeenCalledTimes(1);
  });

  it("while it works: one status line, and the button stays where it is but does nothing more", async () => {
    vi.mocked(pollJob).mockReturnValue(new Promise(() => undefined) as never);
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.click(writeButton());
    expect(screen.getByRole("status").textContent).toBe("Writing the description. This usually takes a few seconds.");
    expect(writeButton().getAttribute("aria-disabled")).toBe("true");
    await user.click(writeButton());
    expect(apiUpload).toHaveBeenCalledTimes(1);
  });

  it("never overwrites alt text, and still writes the long description when alt text is there", async () => {
    vi.mocked(pollJob).mockResolvedValue(WRITTEN as never);
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.type(screen.getByLabelText("Alt text"), "My own words.");
    await user.click(writeButton());
    await waitFor(() => expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe(WRITTEN.summary));
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("My own words.");
    expect(screen.queryByText(/Replace your long description/)).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/^Written\./);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/Long description/)));
  });

  it("asks before replacing a long description that is there, keeps the alt text either way, and Keep leaves it", async () => {
    vi.mocked(pollJob).mockResolvedValue(WRITTEN as never);
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.type(screen.getByLabelText("Alt text"), "My own words.");
    await user.type(screen.getByLabelText(/Long description/), "My own long words.");
    await user.click(writeButton());
    expect(await screen.findByText(/Replace your long description with the new one\? Your alt text is kept\./)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Replace" })));
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("My own words.");
    expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe("My own long words.");
    await user.click(screen.getByRole("button", { name: "Keep" }));
    expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe("My own long words.");
    expect(screen.queryByText(/Replace your long description/)).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Kept your long description.");
  });

  it("Replace puts the written long description in, and still keeps the alt text", async () => {
    vi.mocked(pollJob).mockResolvedValue(WRITTEN as never);
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.type(screen.getByLabelText("Alt text"), "My own words.");
    await user.type(screen.getByLabelText(/Long description/), "My own long words.");
    await user.click(writeButton());
    await user.click(await screen.findByRole("button", { name: "Replace" }));
    expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe(WRITTEN.summary);
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("My own words.");
    expect(screen.getByRole("status").textContent).toMatch(/^Written\./);
  });

  it("a failure is an alert in the server's own words, and what was typed is kept", async () => {
    const detail = "The AI model is not available right now. Write the description yourself.";
    // The real class takes (status, message, payload) and reads `detail` from the payload.
    const e = new ApiError(503, `503 Service Unavailable: ${detail}`, { error: detail });
    // The mock above stands in for it, so give it the same `detail`.
    (e as unknown as { detail: string }).detail = detail;
    vi.mocked(apiUpload).mockRejectedValue(e);
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.type(screen.getByLabelText("Alt text"), "Typed words.");
    await user.click(writeButton());
    expect((await screen.findByRole("alert")).textContent).toBe(e.detail);
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("Typed words.");
    expect(screen.queryByText(/Replace your long description/)).toBeNull();
  });

  it("a job that fails says why too (for example the hourly limit)", async () => {
    vi.mocked(pollJob).mockRejectedValue(new Error("The AI model could not describe this picture: nope"));
    const user = userEvent.setup();
    renderCreate();
    await ready(user);
    await user.click(writeButton());
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not describe this picture/);
  });

  it("without an account it leads to sign up with its own reason", async () => {
    signedIn = false;
    const user = userEvent.setup();
    renderCreate();
    await ready(user, false);
    await user.click(writeButton());
    expect((await screen.findByText(/at \/login/)).textContent).toMatch(/reason=describe(?!d)/);
    expect(apiUpload).not.toHaveBeenCalled();
  });

  it("has no axe violations while it asks whether to replace", async () => {
    vi.mocked(pollJob).mockResolvedValue(WRITTEN as never);
    const user = userEvent.setup();
    const { container } = renderCreate();
    await ready(user);
    await user.type(screen.getByLabelText("Alt text"), "x");
    await user.type(screen.getByLabelText(/Long description/), "y");
    await user.click(writeButton());
    await screen.findByText(/Replace your long description/);
    expect((await axe.run(container)).violations).toEqual([]);
  });
});

// @vitest-environment jsdom
// Editing a saved described image: the form is filled in, Save updates the same row, Write it for me uses the
// kept picture (and is unavailable without one), and leaving with unsaved changes is warned about.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";

vi.mock("../../lib/api", () => ({ apiFetch: vi.fn(), apiUpload: vi.fn(), ApiError: class extends Error {} }));
vi.mock("../../features/circuits/circuits", async (orig) => ({
  ...(await orig<typeof import("../../features/circuits/circuits")>()),
  pollJob: vi.fn(),
}));
vi.mock("../../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));

import { apiFetch, apiUpload } from "../../lib/api";
import { pollJob } from "../../features/circuits/circuits";
import DescribedEdit from "./DescribedEdit";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const record = (over: object = {}) => ({
  flowchart_id: "d1",
  json_data: {} as never,
  summary: "A round cell.",
  short_alt: "A cell.",
  title: "Cell",
  has_image: true,
  is_published: true,
  public_slug: "abc",
  sharing: "link",
  image_public: false,
  ...over,
});
const renderEdit = (over: object = {}) =>
  render(
    <MemoryRouter>
      <DescribedEdit record={record(over)} />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.mocked(apiFetch).mockImplementation((async (path: string) => {
    if (path.endsWith("/image")) return { image_data_url: PNG, image_mime: "image/png" };
    return { flowchart_id: "d1" };
  }) as never);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Edit a described image", () => {
  it("is filled in with what was saved, with the picture beside it and links back and to the shared page", async () => {
    renderEdit();
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Cell");
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A cell.");
    expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe("A round cell.");
    expect(await screen.findByRole("img", { name: "A cell." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the shared page" }).getAttribute("href")).toBe("/p/abc");
    expect(screen.getByRole("heading", { level: 1, name: "Cell" })).toBeTruthy();
  });

  it("Save updates the same row with the changed words, and says so once", async () => {
    const user = userEvent.setup();
    renderEdit();
    await user.clear(screen.getByLabelText("Alt text"));
    await user.type(screen.getByLabelText("Alt text"), "A red cell.");
    expect(screen.getByText(/Changed since saved/).getAttribute("role")).toBe("status");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved.");
    const call = vi.mocked(apiFetch).mock.calls.find((c) => (c[1] as { method?: string })?.method === "PUT")!;
    expect(call[0]).toBe("/flowcharts/d1");
    expect((call[1] as { json: Record<string, unknown> }).json).toEqual({ title: "Cell", short_alt: "A red cell.", summary: "A round cell." });
  });

  it("will not save without alt text: it says why and focuses the field", async () => {
    const user = userEvent.setup();
    renderEdit();
    await user.clear(screen.getByLabelText("Alt text"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Write a short description of the picture.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("Alt text"));
    expect(vi.mocked(apiFetch).mock.calls.some((c) => (c[1] as { method?: string })?.method === "PUT")).toBe(false);
  });

  it("a failed save is an alert and keeps the words", async () => {
    vi.mocked(apiFetch).mockImplementation((async (path: string, init?: { method?: string }) => {
      if (init?.method === "PUT") throw new Error("500 SERVER ERROR: database is down");
      return path.endsWith("/image") ? { image_data_url: PNG } : {};
    }) as never);
    const user = userEvent.setup();
    renderEdit();
    await user.type(screen.getByLabelText("Alt text"), "!");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn’t save it: database is down");
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A cell.!");
  });

  it("Write it for me looks at the kept picture, keeps the alt text, and asks before replacing the long description", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 4 });
    vi.mocked(pollJob).mockResolvedValue({ short_alt: "New alt.", summary: "New long." } as never);
    const user = userEvent.setup();
    renderEdit();
    await screen.findByRole("img", { name: "A cell." });
    await waitFor(() => expect(screen.getByRole("button", { name: "Write it for me" })).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Write it for me" }));
    await user.click(await screen.findByRole("button", { name: "Replace" }));
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A cell.");
    expect((screen.getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe("New long.");
    expect((vi.mocked(apiUpload).mock.calls[0][1] as FormData).get("allow_llm")).toBe("true");
  });

  it("without a kept picture Write it for me is unavailable, and says why", async () => {
    const user = userEvent.setup();
    renderEdit({ has_image: false });
    const button = screen.getByRole("button", { name: "Write it for me" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    const why = document.getElementById(button.getAttribute("aria-describedby")!.split(" ")[1])!;
    expect(why.textContent).toMatch(/no picture was kept/);
    await user.click(button);
    expect(apiUpload).not.toHaveBeenCalled();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("warns before the tab is closed with unsaved changes, and not otherwise", async () => {
    const user = userEvent.setup();
    renderEdit();
    const quiet = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(quiet);
    expect(quiet.defaultPrevented).toBe(false);
    await user.type(screen.getByLabelText("Alt text"), "!");
    const loud = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(loud);
    expect(loud.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  });

  it("has no axe violations", async () => {
    const { container } = renderEdit();
    await screen.findByRole("img", { name: "A cell." });
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

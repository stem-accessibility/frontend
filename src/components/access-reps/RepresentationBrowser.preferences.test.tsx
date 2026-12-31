// @vitest-environment jsdom
// A signed-in student's settings change how the figure's page is laid out and what its downloads hold.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { DEFAULT_PREFERENCES, type Preferences } from "../../features/preferences/preferences";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
let prefs: Preferences = DEFAULT_PREFERENCES;
vi.mock("../../features/preferences/PreferencesProvider", () => ({
  usePreferences: () => ({ prefs, loaded: true, save: async (p: Preferences) => p }),
}));
const downloaded = vi.fn();
vi.mock("../exports/export-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../exports/export-utils")>()),
  downloadTextFile: (...args: unknown[]) => downloaded(...args),
}));

import RepresentationBrowser from "./RepresentationBrowser";

const IMG = "data:image/png;base64,iVBORw0KGgo=";
const NOTE = { note_id: "n1", target_key: null, target_label: "Left ventricle", body: "Thick wall: pumps to the body" };

function show(extra: Partial<React.ComponentProps<typeof RepresentationBrowser>> = {}) {
  return render(
    <MemoryRouter>
      <RepresentationBrowser
        data={{ nodes: [], edges: [] }}
        diagramType="described"
        summary="The heart has four chambers."
        shortAlt="A heart in section."
        title="Heart"
        imageDataUrl={IMG}
        {...extra}
      />
    </MemoryRouter>
  );
}

beforeEach(() => {
  prefs = DEFAULT_PREFERENCES;
  downloaded.mockClear();
  // The browser's speech, which Read aloud needs to show at all.
  vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn(), pause: vi.fn(), resume: vi.fn() });
  vi.stubGlobal("SpeechSynthesisUtterance", function (this: { text: string }, t: string) { this.text = t; });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("layout settings", () => {
  it("as it comes: alt text on the page, original image folded away, no large audio button", () => {
    const { container } = show();
    expect(screen.getByText("A heart in section.")).toBeTruthy();
    expect((container.querySelector("details.original-picture") as HTMLDetailsElement).open).toBe(false);
    expect(container.querySelector(".read-aloud--prominent")).toBeNull();
    expect(container.querySelector("details.long-description-fold")).toBeNull();
  });

  it("original first, no alt text on the page, a large Read aloud button and a folded long description", () => {
    prefs = {
      ...DEFAULT_PREFERENCES,
      layout: { original_first: true, show_alt_text: false, long_description: "collapsed" },
      audio: { prominent_button: true, rate: 1.5 },
    };
    const { container } = show();
    // The original is open, and the first thing on the page after the audio button.
    const original = container.querySelector("details.original-picture") as HTMLDetailsElement;
    expect(original.open).toBe(true);
    const first = container.firstElementChild!.children;
    expect(first[0].classList.contains("read-aloud--prominent")).toBe(true);
    expect(first[1]).toBe(original);
    expect(container.querySelectorAll("details.original-picture").length).toBe(1);
    // The alt text is not on the page as text, but it is still the picture's alt for screen readers.
    expect(screen.queryByText("A heart in section.")).toBeNull();
    expect(screen.getByRole("img", { name: "A heart in section." })).toBeTruthy();
    // The long description is there, folded, under its own heading.
    const fold = container.querySelector("details.long-description-fold") as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(fold.textContent).toContain("The heart has four chambers.");
    // The audio button starts at the student's speed.
    expect(screen.getAllByRole("button", { name: /aloud/i })[0]).toBeTruthy();
    expect((screen.getAllByLabelText(/speed/i)[0] as HTMLSelectElement).value).toBe("1.5");
  });
});

describe("downloads and notes", () => {
  it("puts the student's notes in the Word and LaTeX documents, and tells them how many", async () => {
    const loadNotes = vi.fn(async () => ({ notes: [NOTE], failed: false }));
    const user = userEvent.setup();
    show({ loadNotes });
    await user.click(screen.getByText(/Download editable source/));
    expect((screen.getByLabelText(/Include my notes/) as HTMLInputElement).checked).toBe(true);

    await user.click(screen.getByRole("button", { name: "Word document (.doc)" }));
    await waitFor(() => expect(downloaded).toHaveBeenCalledTimes(1));
    expect(downloaded.mock.calls[0][1]).toContain("Study notes");
    expect(downloaded.mock.calls[0][1]).toContain("Thick wall: pumps to the body");
    expect((await screen.findByText(/with 1 note\./))).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "LaTeX document (.tex)" }));
    await waitFor(() => expect(downloaded).toHaveBeenCalledTimes(2));
    expect(downloaded.mock.calls[1][1]).toContain("Study notes");
    expect(downloaded.mock.calls[1][1]).toContain("Thick wall");
  });

  it("leaves the notes out, and does not even load them, when the box is unchecked", async () => {
    const loadNotes = vi.fn(async () => ({ notes: [NOTE], failed: false }));
    const user = userEvent.setup();
    show({ loadNotes });
    await user.click(screen.getByText(/Download editable source/));
    await user.click(screen.getByLabelText(/Include my notes/));
    await user.click(screen.getByRole("button", { name: "Word document (.doc)" }));
    await waitFor(() => expect(downloaded).toHaveBeenCalledTimes(1));
    expect(downloaded.mock.calls[0][1]).not.toContain("Thick wall");
    expect(loadNotes).not.toHaveBeenCalled();
    expect(await screen.findByText(/Downloaded Word document \(.+\)\./)).toBeTruthy();
  });

  it("starts unchecked when the student's settings say so, and says when the notes could not be loaded", async () => {
    prefs = { ...DEFAULT_PREFERENCES, downloads: { ...DEFAULT_PREFERENCES.downloads, include_notes: false } };
    const loadNotes = vi.fn(async () => ({ notes: [], failed: true }));
    const user = userEvent.setup();
    show({ loadNotes });
    await user.click(screen.getByText(/Download editable source/));
    const box = screen.getByLabelText(/Include my notes/) as HTMLInputElement;
    expect(box.checked).toBe(false);
    await user.click(box);
    await user.click(screen.getByRole("button", { name: "Word document (.doc)" }));
    expect(await screen.findByText(/your notes could not be loaded, so they are not in it/)).toBeTruthy();
  });

  it("has no notes checkbox where there are no notes to include", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByText(/Download editable source/));
    expect(screen.queryByLabelText(/Include my notes/)).toBeNull();
  });
});

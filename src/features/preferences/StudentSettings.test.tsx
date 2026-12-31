// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { DEFAULT_PREFERENCES, PRESETS, withDefaults } from "./preferences";

const save = vi.fn(async (p: unknown) => p);
let loaded = true;
vi.mock("./PreferencesProvider", () => ({
  usePreferences: () => ({ prefs: DEFAULT_PREFERENCES, loaded, save: (p: unknown) => save(p) }),
}));

import StudentSettings from "./StudentSettings";

afterEach(() => {
  cleanup();
  save.mockClear();
  loaded = true;
});

describe("StudentSettings", () => {
  it("fills in a preset without saving, and saves the settings when asked", async () => {
    const user = userEvent.setup();
    render(<StudentSettings />);
    await user.click(screen.getByRole("button", { name: "Focus" }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(/Focus filled in\. Press Save settings to keep it/);
    expect((screen.getByLabelText("Show the original figure first") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Show the alt text on the page") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Put a large Read aloud button at the top") as HTMLInputElement).checked).toBe(true);

    await user.selectOptions(screen.getByLabelText("Lecture study bundle"), "tex");
    await user.click(screen.getByLabelText("Include my notes"));
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const sent = save.mock.calls[0][0] as ReturnType<typeof withDefaults>;
    expect(sent.layout).toEqual({ original_first: true, show_alt_text: false, long_description: "collapsed" });
    expect(sent.audio.prominent_button).toBe(true);
    expect(sent.downloads).toMatchObject({ bundle_format: "tex", include_notes: false });
    expect((await screen.findByText(/^Saved\./)).textContent).toMatch(/every device/);
  });

  it("says so, and keeps the form, when saving fails", async () => {
    save.mockRejectedValueOnce(new Error("rate must be a number from 0.5 to 2."));
    const user = userEvent.setup();
    render(<StudentSettings />);
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect((await screen.findByRole("alert")).textContent).toBe("rate must be a number from 0.5 to 2.");
    expect(screen.getByRole("button", { name: "Save settings" })).toBeTruthy();
  });

  it("waits for the saved settings before showing the form", () => {
    loaded = false;
    render(<StudentSettings />);
    expect(screen.getByRole("status").textContent).toBe("Loading your settings…");
    expect(screen.queryByRole("button", { name: "Save settings" })).toBeNull();
  });

  it("has labelled groups and no axe violations", async () => {
    const { container } = render(<StudentSettings />);
    expect(screen.getAllByRole("group").map((g) => g.querySelector("legend")?.textContent)).toEqual([
      "Start from", "On the figure's page", "Audio", "Downloads",
    ]);
    const result = await axe.run(container);
    expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

describe("withDefaults", () => {
  it("fills what is missing and ignores nonsense", () => {
    expect(withDefaults(null)).toEqual(DEFAULT_PREFERENCES);
    expect(withDefaults({ layout: { original_first: true } }).layout).toEqual({ ...DEFAULT_PREFERENCES.layout, original_first: true });
    expect(PRESETS.map((p) => p.id)).toEqual(["default", "focus", "listen"]);
  });
});

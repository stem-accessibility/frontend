// @vitest-environment jsdom
// The Export format starts on the student's preferred format, until they pick one by hand.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEFAULT_PREFERENCES, type FigureFormat } from "../../features/preferences/preferences";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
let figureFormat: FigureFormat = "txt";
vi.mock("../../features/preferences/PreferencesProvider", () => ({
  usePreferences: () => ({
    prefs: { ...DEFAULT_PREFERENCES, downloads: { ...DEFAULT_PREFERENCES.downloads, figure_format: figureFormat } },
    loaded: true,
    save: async (p: unknown) => p,
  }),
}));

import ShareToolbar from "./ShareToolbar";

afterEach(cleanup);

const show = () =>
  render(<ShareToolbar title="Heart" shortAlt="A heart." summary="Four chambers." json={{ nodes: [], edges: [] }} diagramType="described" publicUrl="https://example.org/p/abc" />);
const checked = () => (screen.getAllByRole("radio") as HTMLInputElement[]).find((r) => r.checked)?.parentElement?.textContent?.trim();

describe("Export format", () => {
  it.each([
    ["txt", "Text"],
    ["html", "HTML"],
    ["md", "Markdown"],
    ["brf", "Braille (.brf)"],
  ] as const)("starts on %s for a student who prefers it", async (pref, label) => {
    figureFormat = pref;
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: /Share and export/ }));
    expect(checked()).toContain(label);
  });

  it("keeps the student's own choice once they pick a format", async () => {
    figureFormat = "html";
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: /Share and export/ }));
    await user.click(screen.getByRole("radio", { name: /^Markdown/ }));
    expect(checked()).toContain("Markdown");
  });
});

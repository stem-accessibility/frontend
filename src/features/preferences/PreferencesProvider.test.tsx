// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { DEFAULT_PREFERENCES } from "./preferences";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
let auth: { user: { id: string } | null; isLoading: boolean } = { user: { id: "u1" }, isLoading: false };
vi.mock("../../auth/AuthProvider", () => ({ useOptionalAuth: () => auth }));
const apiFetch = vi.fn();
vi.mock("../../lib/api", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));

import { PreferencesProvider, usePreferences } from "./PreferencesProvider";

function Show() {
  const { prefs, loaded } = usePreferences();
  return (
    <p>
      {loaded ? "ready" : "loading"} / original first: {String(prefs.layout.original_first)} / bundle: {prefs.downloads.bundle_format}
    </p>
  );
}
const page = () =>
  render(
    <PreferencesProvider>
      <Show />
    </PreferencesProvider>
  );

beforeEach(() => {
  auth = { user: { id: "u1" }, isLoading: false };
  apiFetch.mockReset();
});
afterEach(cleanup);

describe("PreferencesProvider", () => {
  it("reads a signed-in student's settings from their account", async () => {
    apiFetch.mockResolvedValue({
      preferences: { ...DEFAULT_PREFERENCES, layout: { ...DEFAULT_PREFERENCES.layout, original_first: true }, downloads: { ...DEFAULT_PREFERENCES.downloads, bundle_format: "tex" } },
    });
    page();
    await waitFor(() => expect(screen.getByText(/^ready/).textContent).toBe("ready / original first: true / bundle: tex"));
    expect(apiFetch).toHaveBeenCalledWith("/me/preferences");
  });

  it("uses the defaults, and asks for nothing, when nobody is signed in", async () => {
    auth = { user: null, isLoading: false };
    page();
    await waitFor(() => expect(screen.getByText(/^ready/).textContent).toBe("ready / original first: false / bundle: md"));
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("falls back to the defaults if the settings cannot be read", async () => {
    apiFetch.mockRejectedValue(new Error("500"));
    page();
    await waitFor(() => expect(screen.getByText(/^ready/).textContent).toBe("ready / original first: false / bundle: md"));
  });
});

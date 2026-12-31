// @vitest-environment jsdom
// A figure that came from a shared lecture deck offers a way back to the deck.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, isLoading: false }), useOptionalAuth: () => ({ user: null, isLoading: false }) }));
vi.mock("../components/access-reps/RepresentationBrowser", () => ({ default: () => <div>views</div> }));
vi.mock("../features/notes/StudentNotesPanel", () => ({ default: () => null }));
vi.mock("../features/qa/DiagramQaPanel", () => ({ default: () => null }));
vi.mock("../features/diff/CompareWithOriginal", () => ({ default: () => null }));

import PublicFlowchart from "./PublicFlowchart";

const figure = (extra: Record<string, unknown>) => ({
  public_slug: "abc",
  title: "Half adder",
  flowchart_type: "circuit",
  json_data: {},
  summary: "Two gates.",
  short_alt: "A half adder.",
  has_image: false,
  ...extra,
});

function show(extra: Record<string, unknown>) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => figure(extra) })));
  return render(
    <MemoryRouter initialEntries={["/p/abc"]}>
      <Routes>
        <Route path="/p/:public_slug" element={<PublicFlowchart />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(cleanup);

describe("a figure's page, from a deck", () => {
  it("links back to the deck it is on, and says which slide", async () => {
    show({ deck: { title: "Week 3", public_slug: "wk3", page: 4 } });
    const back = await screen.findByRole("link", { name: /Back to the deck: Week 3/ });
    expect(back.getAttribute("href")).toBe("/d/wk3");
    expect(screen.getByText(/this figure is on slide 4/)).toBeTruthy();
  });

  it("has no back link when the figure is not on a shared deck", async () => {
    show({ deck: null });
    await screen.findByRole("heading", { level: 1, name: "Half adder" });
    expect(screen.queryByRole("link", { name: /Back to the deck/ })).toBeNull();
  });
});

describe("a student's copy of a shared figure", () => {
  it("has a Back to the original figure button that goes to the original's page", async () => {
    show({ cloned_from_slug: "orig-1" });
    const back = await screen.findByRole("link", { name: "Back to the original figure" });
    expect(back.getAttribute("href")).toBe("/p/orig-1");
  });

  it("has no such button on a figure that is not a copy", async () => {
    show({ cloned_from_slug: null });
    await screen.findByRole("heading", { level: 1, name: "Half adder" });
    expect(screen.queryByRole("link", { name: "Back to the original figure" })).toBeNull();
  });
});

// @vitest-environment jsdom
// "My STEM images": a lecture deck is one card, and its images are part of it, not cards of their own.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";

vi.mock("../lib/api", () => ({ apiFetch: vi.fn(), getErrorMessage: (e: unknown) => String(e) }));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../components/dashboard/FlowchartThumbnail", () => ({ default: ({ flowchartId }: { flowchartId: string }) => <img alt="" data-testid="thumb" data-id={flowchartId} /> }));
vi.mock("../features/decks/services/lectureDecks", () => ({ listDecks: vi.fn() }));

import { apiFetch } from "../lib/api";
import { listDecks } from "../features/decks/services/lectureDecks";
import Dashboard from "./Dashboard";

afterEach(() => {
  cleanup();
  vi.mocked(apiFetch).mockReset();
  vi.mocked(listDecks).mockReset();
});

const image = (id: string, title: string, extra = {}) => ({ flowchart_id: id, title, summary: "", has_image: false, is_published: false, ...extra });
const deck = {
  deck_id: "d1", title: "Week 3 slides", source_kind: "upload", stage: "review", sharing: "link", public_slug: "wk3",
  counts: { slides: 12, diagrams: 4, skipped: 0, read: 3, confirmed: 3 }, created_at: null,
};

function show() {
  return render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>
  );
}

describe("My STEM images with lecture decks", () => {
  it("shows one card for the deck and none for its images, with a link to the deck and its accessible page", async () => {
    vi.mocked(apiFetch).mockResolvedValue([image("a", "Alone"), image("b", "Heart", { deck_id: "d1" }), image("c", "Lung", { deck_id: "d1" })] as never);
    vi.mocked(listDecks).mockResolvedValue([deck] as never);
    const { container } = show();
    expect(await screen.findByRole("heading", { level: 2, name: "Week 3 slides" })).toBeTruthy();
    expect(screen.getByText("Alone")).toBeTruthy();
    expect(screen.queryByText("Heart")).toBeNull();
    expect(screen.getByText("12 slides, 3 images")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open the deck/ }).getAttribute("href")).toBe("/lecture-decks/d1");
    expect(screen.getByRole("link", { name: /Accessible page/ }).getAttribute("href")).toBe("/d/wk3");
    expect((await axe.run(container)).violations.map((v) => v.id)).toEqual([]);
  });

  it("the deck card shows the picture of its first image, by slide", async () => {
    vi.mocked(apiFetch).mockResolvedValue([
      image("late", "Lung", { deck_id: "d1", deck_page: 7 }),
      image("early", "Heart", { deck_id: "d1", deck_page: 2 }),
    ] as never);
    vi.mocked(listDecks).mockResolvedValue([deck] as never);
    show();
    await screen.findByText("Week 3 slides");
    const thumbs = screen.getAllByTestId("thumb");
    expect(thumbs).toHaveLength(1);
    expect(thumbs[0].getAttribute("data-id")).toBe("early");
  });

  it("without slide numbers the deck card shows its oldest image, since the list is newest first", async () => {
    vi.mocked(apiFetch).mockResolvedValue([image("newer", "Lung", { deck_id: "d1" }), image("older", "Heart", { deck_id: "d1" })] as never);
    vi.mocked(listDecks).mockResolvedValue([deck] as never);
    show();
    await screen.findByText("Week 3 slides");
    expect(screen.getByTestId("thumb").getAttribute("data-id")).toBe("older");
  });

  it("a search finds an image inside a deck by showing the deck with how many matches", async () => {
    vi.mocked(apiFetch).mockResolvedValue([image("a", "Alone"), image("b", "Heart", { deck_id: "d1" })] as never);
    vi.mocked(listDecks).mockResolvedValue([deck] as never);
    show();
    await screen.findByText("Week 3 slides");
    await userEvent.type(screen.getByRole("searchbox"), "heart");
    expect(await screen.findByText("1 match inside")).toBeTruthy();
    expect(screen.queryByText("Alone")).toBeNull();
  });

  it("if the decks cannot be loaded, the images are shown rather than hidden", async () => {
    vi.mocked(apiFetch).mockResolvedValue([image("b", "Heart", { deck_id: "d1" })] as never);
    vi.mocked(listDecks).mockRejectedValue(new Error("nope"));
    show();
    expect(await screen.findByText("Heart")).toBeTruthy();
  });
});

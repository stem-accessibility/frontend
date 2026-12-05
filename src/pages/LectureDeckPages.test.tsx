// @vitest-environment jsdom
// Lecture decks: adding slides, finding circuits a few slides at a time, a refused confirm that
// says what is missing, and the student page.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import halfAdder from "../components/access-reps/circuit/fixtures/half-adder.json";

vi.mock("../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  apiFetch: vi.fn(),
  apiUpload: vi.fn(),
  publicFetch: vi.fn(),
}));
vi.mock("../services/circuits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/circuits")>()),
  getCircuitOptions: vi.fn(),
}));
vi.mock("../services/lectureDecks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/lectureDecks")>()),
  listDecks: vi.fn(),
  createDeckFromLink: vi.fn(),
  getDeck: vi.fn(),
  updateDeck: vi.fn(),
  findCircuits: vi.fn(),
  getDiagram: vi.fn(),
  diagramImage: vi.fn(),
  confirmDiagram: vi.fn(),
  getPublicDeck: vi.fn(),
}));

import { ApiError } from "../lib/api";
import { getCircuitOptions } from "../services/circuits";
import {
  confirmDiagram,
  createDeckFromLink,
  findCircuits,
  getDeck,
  getDiagram,
  getPublicDeck,
  listDecks,
  updateDeck,
  type DeckDiagram,
  type LectureDeckDetail,
} from "../services/lectureDecks";
import LectureDecksPage from "./LectureDecksPage";
import LectureDeckPage from "./LectureDeckPage";
import PublicDeckPage from "./PublicDeckPage";

function Probe() {
  const { deckId } = useParams();
  return <p>workspace {deckId}</p>;
}

function at(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lecture-decks" element={<LectureDecksPage />} />
        <Route path="/lecture-decks/:deckId" element={<LectureDeckPage />} />
        <Route path="/probe/:deckId" element={<Probe />} />
        <Route path="/d/:slug" element={<PublicDeckPage />} />
      </Routes>
    </MemoryRouter>
  );
}

const diagram = (over: Partial<DeckDiagram> = {}): DeckDiagram => ({
  diagram_id: "g1",
  page: 1,
  kind: "circuit",
  box: [100, 100, 500, 500],
  origin: "found",
  status: "done",
  reviewed: false,
  attempts: 1,
  attempts_left: 1,
  error: null,
  flowchart_id: null,
  has_crop: false,
  stale: false,
  title: "Half adder",
  short_alt: "",
  has_result: true,
  ...over,
});

const deck = (over: Partial<LectureDeckDetail> = {}): LectureDeckDetail => ({
  deck_id: "d1",
  title: "Week 3",
  source_kind: "upload",
  source_url: null,
  source_name: "week3.pdf",
  stage: "finding",
  error: null,
  sharing: "private",
  public_slug: null,
  image_public: false,
  has_pending_resync: false,
  created_at: null,
  updated_at: null,
  counts: { slides: 5, diagrams: 0, read: 0, confirmed: 0 },
  slides: [1, 2, 3, 4, 5].map((page) => ({
    page,
    width: 1600,
    height: 900,
    status: "new" as const,
    detect_error: null,
    regions: null,
    image_endpoint: "",
  })),
  diagrams: [],
  ...over,
});

beforeEach(() => {
  vi.mocked(getCircuitOptions).mockResolvedValue({
    available: true,
    model: "anthropic/claude-haiku-5.5",
    render: false,
    types: [],
    max_image_bytes: 1,
  });
  vi.mocked(listDecks).mockResolvedValue([]);
  vi.mocked(updateDeck).mockResolvedValue(deck());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("/lecture-decks", () => {
  it("adds a deck from a link and opens it", async () => {
    vi.mocked(createDeckFromLink).mockResolvedValue(deck({ deck_id: "d9" }));
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/lecture-decks"]}>
        <Routes>
          <Route path="/lecture-decks" element={<LectureDecksPage />} />
          <Route path="/lecture-decks/:deckId" element={<Probe />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText("No lecture decks yet.")).toBeTruthy();
    expect(screen.getByText(/Anthropic’s Claude Haiku 5\.5, through OpenRouter/)).toBeTruthy();
    await user.click(screen.getByLabelText(/A link/));
    await user.type(screen.getByLabelText("Link to the slides"), "docs.google.com/x");
    await user.click(screen.getByRole("button", { name: "Add the slides" }));
    expect(screen.getByRole("alert").textContent).toMatch(/full link/);
    expect(createDeckFromLink).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText("Link to the slides"));
    await user.type(screen.getByLabelText("Link to the slides"), "https://docs.google.com/presentation/d/x/edit");
    await user.click(screen.getByRole("button", { name: "Add the slides" }));
    expect(await screen.findByText("workspace d9")).toBeTruthy();
    expect(createDeckFromLink).toHaveBeenCalledWith("https://docs.google.com/presentation/d/x/edit", "");
  });
});

describe("/lecture-decks/:id", () => {
  it("looks for circuits three slides at a time and reports what it found", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck());
    let running = 0;
    let most = 0;
    vi.mocked(findCircuits).mockImplementation(async (_d, page) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      if (page === 4) throw new Error("model failed");
      return { page, found: 1, regions: [] };
    });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Find circuits on the slides not looked at yet" }));
    await waitFor(() => expect(screen.getByText(/^Done\. Found 4 circuits\./)).toBeTruthy());
    expect(findCircuits).toHaveBeenCalledTimes(5);
    expect(most).toBe(3);
    expect(screen.getByText(/Couldn't look at slide 4; draw those boxes by hand/)).toBeTruthy();
  });

  it("says what is missing when a circuit can't be confirmed yet", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [diagram()] }));
    vi.mocked(getDiagram).mockResolvedValue({
      ...diagram(),
      result: { json_data: halfAdder as never, title: "Half adder", short_alt: "", summary: "## Purpose\nAdds." },
    });
    vi.mocked(confirmDiagram).mockRejectedValue(
      new ApiError(409, "409 Conflict", { error: "Missing", missing: ["short_alt"] })
    );
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const card = await screen.findByRole("article", { name: /Slide 1, box 1: Half adder/ });
    await waitFor(() => expect(within(card).getByLabelText("Alt text")).toBeTruthy());
    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    expect((await within(card).findByRole("alert")).textContent).toMatch(/Missing the alt text/);

    // The circuit's own description can fill in the empty alt text.
    await user.click(within(card).getByRole("button", { name: "Fill in the empty text from the circuit" }));
    expect((within(card).getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe(
      "Half adder: XOR and AND gates."
    );
  });
});

describe("/d/:slug", () => {
  it("lists each shared circuit with its alt text and a link to its page", async () => {
    vi.mocked(getPublicDeck).mockResolvedValue({
      title: "Week 3",
      slides: 12,
      updated_at: null,
      diagrams: [
        { diagram_id: "g1", page: 4, kind: "circuit", title: "Half adder", short_alt: "XOR and AND.", public_slug: "abc", image_endpoint: null },
        { diagram_id: "g2", page: 7, kind: "circuit", title: null, short_alt: null, public_slug: "def", image_endpoint: null },
      ],
    });
    at("/d/xyz");
    expect(await screen.findByRole("heading", { level: 1, name: "Week 3" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Half adder" }).getAttribute("href")).toBe("/p/abc");
    expect(screen.getByRole("link", { name: "Circuit on slide 7" }).getAttribute("href")).toBe("/p/def");
    expect(screen.getByText("XOR and AND.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("explains a link that isn't shared", async () => {
    vi.mocked(getPublicDeck).mockRejectedValue(new Error("404"));
    at("/d/nope");
    expect((await screen.findByRole("alert")).textContent).toMatch(/isn't shared/);
  });
});

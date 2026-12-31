// @vitest-environment jsdom
// Lecture decks: adding slides, finding circuits a few slides at a time, a refused confirm that
// says what is missing, and the student page.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import halfAdder from "../../circuits/views/fixtures/half-adder.json";

vi.mock("../../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../../../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../../../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/api")>()),
  apiFetch: vi.fn(),
  apiUpload: vi.fn(),
  publicFetch: vi.fn(),
}));
vi.mock("../../circuits/circuits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../circuits/circuits")>()),
  getCircuitOptions: vi.fn(),
}));
vi.mock("../services/lectureDecks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/lectureDecks")>()),
  listDecks: vi.fn(),
  createDeckFromLink: vi.fn(),
  deleteDeck: vi.fn(),
  getDeck: vi.fn(),
  updateDeck: vi.fn(),
  findCircuits: vi.fn(),
  saveBoxes: vi.fn(),
  slideImage: vi.fn(),
  readBox: vi.fn(),
  describeBox: vi.fn(),
  cropBox: vi.fn(),
  updateDiagram: vi.fn(),
  getDiagram: vi.fn(),
  diagramImage: vi.fn(),
  confirmDiagram: vi.fn(),
  getPublicDeck: vi.fn(),
}));

import { ApiError } from "../../../lib/api";
import { getCircuitOptions } from "../../circuits/circuits";
import {
  confirmDiagram,
  createDeckFromLink,
  deleteDeck,
  diagramImage,
  describeBox,
  findCircuits,
  getDeck,
  getDiagram,
  getPublicDeck,
  listDecks,
  readBox,
  saveBoxes,
  slideImage,
  updateDeck,
  updateDiagram,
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
  skipped: false,
  what: null,
  context: null,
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
  counts: { slides: 5, diagrams: 0, skipped: 0, read: 0, confirmed: 0 },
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
  vi.mocked(slideImage).mockResolvedValue("data:image/png;base64,AA==");
});

/** A promise and the function that settles it, for work that should still be running. */
function later<T>() {
  let settle: (v: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (settle = resolve));
  return { promise, settle };
}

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
  it("looks for figures three slides at a time and reports what it found", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck());
    let running = 0;
    let most = 0;
    vi.mocked(findCircuits).mockImplementation(async (_d, page) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      if (page === 4) throw new Error("model failed");
      return { page, found: 1, skipped: 0, regions: [] };
    });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Find figures with AI" }));
    await waitFor(() => expect(screen.getByText(/^Done\. Found 4 figures\./)).toBeTruthy());
    expect(findCircuits).toHaveBeenCalledTimes(5);
    expect(most).toBe(3);
    expect(screen.getByText(/Couldn't look at slide 4; draw those boxes by hand/)).toBeTruthy();
  });

  it("keeps unsaved boxes when finding figures finishes during step 2, adding the new ones", async () => {
    const found = diagram({ diagram_id: "found-1", status: "draft", has_result: false, box: [600, 100, 900, 400] });
    vi.mocked(getDeck)
      .mockResolvedValueOnce(deck({ slides: deck().slides.slice(0, 1) }))
      .mockResolvedValue(deck({ slides: deck().slides.slice(0, 1), diagrams: [found] }));
    const finding = later<{ page: number; found: number; skipped: number; regions: [] }>();
    vi.mocked(findCircuits).mockReturnValue(finding.promise);
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Find figures with AI" }));
    await user.click(screen.getByRole("button", { name: "2. Check the boxes" }));
    await user.click(await screen.findByRole("button", { name: "Add a box" }));
    expect(screen.getByText("Unsaved boxes")).toBeTruthy();

    finding.settle({ page: 1, found: 1, skipped: 0, regions: [] });
    expect(await screen.findByText(/1 new box was found on this slide and added to yours/)).toBeTruthy();
    expect(screen.getByText("Unsaved boxes")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Remove box \d/ }).length).toBe(2);
  });

  it("saves unsaved boxes before moving to another step", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "boxes", slides: deck().slides.slice(0, 1) }));
    vi.mocked(saveBoxes).mockResolvedValue({ page: 1, status: "found", diagrams: [diagram({ status: "draft" })] });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Add a box" }));
    await user.click(screen.getByRole("button", { name: "3. Review" }));
    await waitFor(() => expect(saveBoxes).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveBoxes).mock.calls[0][2]).toHaveLength(1);
    expect(await screen.findByRole("heading", { level: 2, name: "Review" })).toBeTruthy();
  });

  it("says how many decorative images were set aside", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck());
    vi.mocked(findCircuits).mockResolvedValue({ page: 1, found: 1, skipped: 2, regions: [] });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Find figures with AI" }));
    await waitFor(() => expect(screen.getByText(/10 decorative images were set aside/)).toBeTruthy());
  });

  it("step 2 sends each box's kind and whether it is set aside, and counts only the boxes to do", async () => {
    const boxes = [
      diagram({ diagram_id: "a", kind: "flowchart", status: "draft", has_result: false, what: "a flowchart" }),
      diagram({ diagram_id: "b", kind: "decorative", skipped: true, status: "draft", has_result: false, what: "the logo", box: [0, 0, 90, 90] }),
    ];
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "boxes", slides: deck().slides.slice(0, 1), diagrams: boxes }));
    vi.mocked(saveBoxes).mockResolvedValue({ page: 1, status: "found", diagrams: boxes });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    expect(await screen.findByRole("option", { name: "Slide 1: 1 boxes" })).toBeTruthy();
    // The logo is listed apart, with a way back.
    expect(await screen.findByRole("heading", { name: "Set aside (1)" })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("What kind of figure"), "chart");
    await user.click(screen.getByRole("button", { name: "Bring back box 2" }));
    await user.click(screen.getByRole("button", { name: "Save boxes" }));
    await waitFor(() => expect(saveBoxes).toHaveBeenCalledTimes(1));
    const sent = vi.mocked(saveBoxes).mock.calls[0][2];
    expect(sent.map((b) => [b.diagram_id, b.kind, b.skipped])).toEqual([
      ["a", "chart", false],
      ["b", "illustration", false], // a decorative picture brought back becomes something
    ]);
  });

  it("step 3 reads circuits, gives described and flowchart kinds their own card, and says an unknown kind can't be read", async () => {
    const list = [
      diagram({ diagram_id: "c", kind: "circuit", status: "draft", has_result: false, attempts: 0, attempts_left: 2 }),
      diagram({ diagram_id: "p", kind: "photograph", status: "draft", has_result: false, what: "a heart" }),
      diagram({ diagram_id: "f", kind: "describe_only", status: "draft", has_result: false, what: "a process" }),
      diagram({ diagram_id: "s", kind: "decorative", skipped: true, status: "draft", has_result: false }),
    ];
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: list }));
    vi.mocked(getDiagram).mockImplementation(async (_d, id) => ({ ...list.find((d) => d.diagram_id === id)!, result: null }));
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    at("/lecture-decks/d1");
    expect(await screen.findByRole("button", { name: "Read the 1 box not read yet" })).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(2); // the circuit and the photograph
    expect(screen.getByRole("heading", { name: "Slide 1, box 2: Photograph, a heart" })).toBeTruthy();
    expect(screen.getByText(/describe_only \(a process\)\. Reading this kind of figure is not available yet/)).toBeTruthy();
    // The agreement is said once, and the card's button is described by it.
    expect(screen.getAllByText(/Write it for me and Write all send the image/)).toHaveLength(1);
  });

  it("Write all fills only the empty alt text and long descriptions, never words that are there, and says so beside the button", async () => {
    const list = [
      diagram({ diagram_id: "a", kind: "photograph", status: "draft", has_result: false, short_alt: null, title: null, what: "a heart" }),
      diagram({ diagram_id: "b", kind: "table", status: "done", has_result: true, short_alt: "Already written." }),
      diagram({ diagram_id: "c", kind: "illustration", status: "draft", has_result: false, short_alt: null, title: "Cell" }),
    ];
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: list }));
    vi.mocked(getDiagram).mockImplementation(async (_d, id) => {
      const box = list.find((d) => d.diagram_id === id)!;
      // Box b already has both alt text and a long description; box c only a long description.
      const result = id === "b" ? { short_alt: "Already written.", summary: "Already long.", title: "T" } : id === "c" ? { summary: "My own long words." } : null;
      return { ...box, result };
    });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(describeBox).mockImplementation(async (_d, id) => ({ short_alt: `Alt for ${id}.`, summary: `Long for ${id}.` }));
    vi.mocked(updateDiagram).mockImplementation(async (_d, id) => ({ ...list.find((d) => d.diagram_id === id)!, result: null }));
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Write all on slide 1" }));
    expect(await screen.findByText(/^Wrote the missing words for 2 boxes on slide 1\. Words that were already there were not changed/)).toBeTruthy();
    // Box b had everything: it was not even asked. Box c keeps its own long description.
    expect(vi.mocked(describeBox).mock.calls.map((c) => c[1]).sort()).toEqual(["a", "c"]);
    const saved = vi.mocked(updateDiagram).mock.calls.map((c) => [c[1], c[2].short_alt, c[2].summary]);
    expect(saved).toContainEqual(["a", "Alt for a.", "Long for a."]);
    expect(saved).toContainEqual(["c", "Alt for c.", "My own long words."]);
    // The words show in the cards at once.
    const [cardA] = screen.getAllByRole("article");
    expect((within(cardA).getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("Alt for a.");
  });

  it("Write all says when there is nothing to write, instead of doing nothing", async () => {
    const box = diagram({ diagram_id: "b", kind: "table", status: "done", has_result: true, short_alt: "Words." });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: { short_alt: "Words.", summary: "Long." } });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Write all on slide 1" }));
    expect(await screen.findByText("Nothing to write on slide 1: every box already has alt text and a long description.")).toBeTruthy();
    expect(describeBox).not.toHaveBeenCalled();
  });

  it("a described card writes for the box, then saves and becomes its own figure by itself", async () => {
    const box = diagram({ diagram_id: "p", kind: "photograph", status: "draft", has_result: false, has_crop: true, short_alt: null, what: "a heart" });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(describeBox).mockResolvedValue({ short_alt: "A heart in section.", summary: "Four chambers." });
    vi.mocked(updateDiagram).mockResolvedValue({ ...box, status: "done", has_result: true, result: null });
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: { ...box, status: "confirmed", flowchart_id: "f9" }, flowchart_id: "f9", created: true });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    await waitFor(() => expect(within(article).getByRole("button", { name: "Write it for me" }).getAttribute("aria-disabled")).toBeNull());
    await user.click(within(article).getByRole("button", { name: "Write it for me" }));
    await waitFor(() => expect((within(article).getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A heart in section."));
    expect((within(article).getByLabelText(/Long description/) as HTMLTextAreaElement).value).toBe("Four chambers.");
    expect(vi.mocked(describeBox).mock.calls[0][1]).toBe("p");
    // No Save or Confirm button: it saves and becomes its own STEM image by itself.
    expect(within(article).queryByRole("button", { name: /^(Confirm|Save words)$/ })).toBeNull();
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "p"), { timeout: 5000 });
    expect(vi.mocked(updateDiagram).mock.calls[0][2]).toMatchObject({ short_alt: "A heart in section.", summary: "Four chambers." });
    expect(await within(article).findByRole("link", { name: "Open it" })).toBeTruthy();
  });

  it("a flowchart box is read with Read all, and its card starts from the drafted words", async () => {
    const box = diagram({
      diagram_id: "f", kind: "flowchart", status: "draft", has_result: false, has_crop: true, short_alt: null,
      what: "a process", attempts: 0, attempts_left: 2,
      draft_short_alt: "A flowchart from Start to Stop.", draft_summary: "Start leads to Stop.",
    });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(readBox).mockResolvedValue({ diagram_id: "f" });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article", { name: /Flowchart, a process/ });
    await waitFor(() => expect((within(article).getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A flowchart from Start to Stop."));
    expect(within(article).getByText(/Drafted from the whole slide\. Check it\./)).toBeTruthy();
    expect((within(article).getByLabelText("Title") as HTMLInputElement).value).toBe(""); // alt text goes in the alt box, not the title
    expect((within(article).getByLabelText("Title") as HTMLInputElement).placeholder).toBe("a process");
    expect(within(article).getByText("Read the box to find its shapes and links, then check the words.")).toBeTruthy();
    expect(screen.getByText(/also sends its image to Google Cloud Vision/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Read the 1 box not read yet" }));
    await waitFor(() => expect(readBox).toHaveBeenCalledWith("d1", "f", expect.anything()));
  });

  it("a flowchart card says how many shapes and links were read, then saves the drafted words and confirms by itself", async () => {
    const box = diagram({
      diagram_id: "f", kind: "flowchart", status: "done", has_result: true, has_crop: true, short_alt: null,
      what: "a process", attempts: 1, attempts_left: 1, draft_short_alt: "A flowchart.", draft_summary: "",
    });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    const graph = { nodes: [{ id: "a" }, { id: "b" }, { id: "c" }], edges: [{ id: "e1" }, { id: "e2" }] };
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: { json_data: graph as never } });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(updateDiagram).mockResolvedValue({ ...box, short_alt: "A flowchart.", result: null });
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: { ...box, status: "confirmed", flowchart_id: "f9" }, flowchart_id: "f9", created: true });
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    expect(await within(article).findByText("Read: 3 shapes and 2 links. Check the words.")).toBeTruthy();
    expect(within(article).getByRole("button", { name: "Read again" })).toBeTruthy();
    expect(within(article).getByText("1 read left for this box.")).toBeTruthy();
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "f"), { timeout: 5000 });
    expect(vi.mocked(updateDiagram).mock.calls[0][2]).toMatchObject({ short_alt: "A flowchart.", title: "" });
    const link = await within(article).findByRole("link", { name: /Open it in the editor/ });
    expect(link.getAttribute("href")).toBe("/editor/f9");
  });

  it("a flowchart that could not be read says so in words, and its words are saved but it waits for a read", async () => {
    const box = diagram({
      diagram_id: "f2", kind: "tree", status: "draft", has_result: false, has_crop: true, short_alt: null,
      attempts: 0, attempts_left: 2,
    });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(readBox).mockRejectedValue(new ApiError(400, "400 Bad Request: No figures or figures found. Add if missing.", { error: "No figures or figures found. Add if missing." }));
    vi.mocked(updateDiagram).mockResolvedValue({ ...box, short_alt: "Words.", result: null });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    await user.click(within(article).getByRole("button", { name: "Read this box" }));
    expect(await within(article).findByText(/Reading failed: .*No figures or figures found\. Add if missing\./)).toBeTruthy();
    await user.type(within(article).getByLabelText("Alt text"), "Words.");
    expect(await within(article).findByText("Saved. Read the box to finish.", {}, { timeout: 5000 })).toBeTruthy();
    expect(confirmDiagram).not.toHaveBeenCalledWith("d1", "f2");
  });

  it("a chart box is read with Read all, and its card shows the table, the estimates note and the warnings", async () => {
    const box = diagram({
      diagram_id: "c1", kind: "chart", status: "draft", has_result: false, has_crop: true, short_alt: null,
      what: "a bar chart", attempts: 0, attempts_left: 2,
      draft_short_alt: "A bar chart of sales by year.", draft_summary: "Sales rise.",
    });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(readBox).mockResolvedValue({ diagram_id: "c1" });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article", { name: /Chart, a bar chart/ });
    await waitFor(() => expect((within(article).getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("A bar chart of sales by year."));
    expect(within(article).getByText("Read the box to find the chart's data, then check the table and the words.")).toBeTruthy();
    expect(within(article).queryByRole("table")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Read the 1 box not read yet" }));
    await waitFor(() => expect(readBox).toHaveBeenCalledWith("d1", "c1", expect.anything()));
  });

  it("a read chart shows its data as a real table, says the values are estimates, and links to Visualizations", async () => {
    const box = diagram({
      diagram_id: "c1", kind: "chart", status: "done", has_result: true, has_crop: true, short_alt: null,
      what: "a bar chart", attempts: 1, attempts_left: 1, draft_short_alt: "A bar chart.", draft_summary: "",
    });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    const json_data = {
      dataset: { columns: ["Year", "Sales"], rows: [{ Year: "2023", Sales: 14 }, { Year: "2024", Sales: 20 }] },
      config: { preset: "bar" },
    };
    vi.mocked(getDiagram).mockResolvedValue({
      ...box,
      result: { json_data: json_data as never, values_are_estimated: true, warnings: ["The title could not be read."] },
    });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(updateDiagram).mockResolvedValue({ ...box, short_alt: "A bar chart.", result: null });
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: { ...box, status: "confirmed", flowchart_id: "f9" }, flowchart_id: "f9", created: true });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    expect(await within(article).findByText("Read: a bar chart with 2 rows and 2 columns. Check the table and the words.")).toBeTruthy();
    const table = within(article).getByRole("table", { name: /What was read from the chart/ });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Year", "Sales"]);
    expect(within(table).getByRole("cell", { name: "20" })).toBeTruthy();
    expect(within(article).getByText("The values are estimates read from the image. Check them against the chart.")).toBeTruthy();
    await user.click(within(article).getByText(/Notes from reading the chart/));
    expect(within(article).getByText("The title could not be read.")).toBeTruthy();
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "c1"), { timeout: 5000 });
    const link = await within(article).findByRole("link", { name: "Open it in Visualizations to fix the data" });
    expect(link.getAttribute("href")).toBe("/charts?row=f9");
  });

  it("a chart that could not be read says so, and its words are saved but it waits for a read", async () => {
    const box = diagram({ diagram_id: "c2", kind: "chart", status: "draft", has_result: false, has_crop: true, short_alt: null, attempts: 0, attempts_left: 2 });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(readBox).mockRejectedValue(new ApiError(400, "400 Bad Request: No data could be read from this chart.", { error: "No data could be read from this chart." }));
    vi.mocked(updateDiagram).mockResolvedValue({ ...box, short_alt: "Words.", result: null });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    await user.click(within(article).getByRole("button", { name: "Read this box" }));
    expect(await within(article).findByText(/Reading failed: No data could be read from this chart\./)).toBeTruthy();
    await user.type(within(article).getByLabelText("Alt text"), "Words.");
    expect(await within(article).findByText("Saved. Read the box to finish.", {}, { timeout: 5000 })).toBeTruthy();
    expect(confirmDiagram).not.toHaveBeenCalledWith("d1", "c2");
  });

  it("the review step with a read chart and its table has no axe violations", async () => {
    const box = diagram({ diagram_id: "c1", kind: "chart", status: "done", has_result: true, has_crop: true, short_alt: null, what: "a bar chart", attempts: 1, attempts_left: 1 });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    const json_data = { dataset: { columns: ["Year", "Sales"], rows: [{ Year: "2023", Sales: 14 }] }, config: { preset: "bar" } };
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: { json_data: json_data as never, values_are_estimated: true, warnings: ["Check the axis."] } });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const { container } = at("/lecture-decks/d1");
    await screen.findByRole("table");
    await screen.findByRole("img", { name: /as cut from the slide/ });
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  it("the review step with a described card has no axe violations", async () => {
    const box = diagram({ diagram_id: "p", kind: "photograph", status: "draft", has_result: false, has_crop: true, short_alt: null, what: "a heart" });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const { container } = at("/lecture-decks/d1");
    await screen.findByRole("article");
    await screen.findByRole("img", { name: /as cut from the slide/ });
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  it("words save without alt text, but the box only becomes a figure once it has alt text", async () => {
    const box = diagram({ diagram_id: "q", kind: "equation", status: "draft", has_result: false, has_crop: true, short_alt: null });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(updateDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: { ...box, status: "confirmed", flowchart_id: "f9" }, flowchart_id: "f9", created: true });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    await user.type(within(article).getByLabelText(/Long description/), "Only a long description.");
    expect(await within(article).findByText("Saved. Add alt text to make it accessible.", {}, { timeout: 5000 })).toBeTruthy();
    expect(vi.mocked(updateDiagram).mock.calls.at(-1)![2]).toMatchObject({ short_alt: "", summary: "Only a long description." });
    expect(confirmDiagram).not.toHaveBeenCalledWith("d1", "q");
    await user.type(within(article).getByLabelText("Alt text"), "An equation.");
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "q"), { timeout: 5000 });
  }, 15000);

  it("a read flowchart becomes a figure without alt text, because its description comes from its structure", async () => {
    const box = diagram({ diagram_id: "fx", kind: "flowchart", status: "done", has_result: true, has_crop: true, short_alt: null, attempts: 1, attempts_left: 1 });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: { json_data: { nodes: [{ id: "a" }], edges: [] } as never } });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: { ...box, status: "confirmed", flowchart_id: "f9" }, flowchart_id: "f9", created: true });
    at("/lecture-decks/d1");
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "fx"), { timeout: 5000 });
  }, 12000);

  it("a read circuit with alt text but no long description still gets one and becomes a figure by itself", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [diagram({ diagram_id: "e2" })] }));
    vi.mocked(getDiagram).mockResolvedValue({
      ...diagram({ diagram_id: "e2" }),
      result: { json_data: halfAdder as never, title: "Half adder", short_alt: "My alt.", summary: "" },
    });
    vi.mocked(updateDiagram).mockResolvedValue({ ...diagram({ diagram_id: "e2" }), result: null });
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: diagram({ diagram_id: "e2", status: "confirmed", flowchart_id: "f9" }), flowchart_id: "f9", created: true });
    at("/lecture-decks/d1");
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "e2"), { timeout: 5000 });
    expect(vi.mocked(updateDiagram).mock.calls.at(-1)![2]).toMatchObject({ short_alt: "My alt." });
    expect(String(vi.mocked(updateDiagram).mock.calls.at(-1)![2].summary).length).toBeGreaterThan(0);
  }, 12000);

  it("Next slide that is not accessible yet skips slides with nothing to do, and is gone after the last one", async () => {
    const a = diagram({ diagram_id: "z1", page: 5, kind: "photograph", status: "draft", has_result: false, has_crop: true, short_alt: null });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [a] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...a, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await screen.findByRole("heading", { level: 3, name: "Slide 1" });
    expect(screen.queryByRole("button", { name: /^Previous slide/ })).toBeNull();
    // Slides 2 to 4 have no figures, so one press goes straight to slide 5.
    await user.click(screen.getAllByRole("button", { name: "Next slide that is not accessible yet" })[0]);
    await screen.findByRole("heading", { level: 3, name: "Slide 5" });
    expect(screen.queryByRole("button", { name: /^Next slide/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Next: share" })).toBeTruthy();
  }, 15000);

  it("a kind that was got wrong can be changed while reviewing; the box starts over as the new kind", async () => {
    const box = diagram({ diagram_id: "k1", kind: "photograph", status: "draft", has_result: false, has_crop: true, short_alt: null });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    vi.mocked(saveBoxes).mockResolvedValue({ page: 1, status: "found", diagrams: [{ ...box, kind: "chart" }] });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    await user.selectOptions(within(article).getByLabelText("Kind of figure"), "chart");
    // Picking a kind changes nothing yet: arrowing through the menu must not throw the box's work away.
    expect(saveBoxes).not.toHaveBeenCalled();
    await user.click(within(article).getByRole("button", { name: "Change to Chart" }));
    await waitFor(() => expect(saveBoxes).toHaveBeenCalled());
    expect(vi.mocked(saveBoxes).mock.calls[0][2]).toEqual([{ diagram_id: "k1", box: box.box, kind: "chart", skipped: false }]);
    expect(await screen.findByText(/changed to Chart\. It starts over/)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: /Slide 1, box 1: Chart/ })).toBeTruthy();
  });

  it("a read chart is drawn beside the original image", async () => {
    const box = diagram({ diagram_id: "c3", kind: "chart", status: "done", has_result: true, has_crop: true, short_alt: null, attempts: 1, attempts_left: 1 });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    const json_data = { dataset: { columns: ["Year", "Sales"], rows: [{ Year: "2023", Sales: 14 }, { Year: "2024", Sales: 20 }] }, config: { preset: "bar", categoryColumn: "Year", valueColumn: "Sales" } };
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: { json_data: json_data as never } });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    at("/lecture-decks/d1");
    const article = await screen.findByRole("article");
    expect(await within(article).findByText("Drawn from what was read")).toBeTruthy();
    expect(within(article).getByText("From the slide")).toBeTruthy();
  });

  it("review goes one slide at a time, and Next slide that is not accessible yet jumps to the next slide with something to do", async () => {
    const a = diagram({ diagram_id: "s1", page: 1, kind: "photograph", status: "draft", has_result: false, has_crop: true, short_alt: null });
    const b = diagram({ diagram_id: "s2", page: 2, kind: "equation", status: "draft", has_result: false, has_crop: true, short_alt: null });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [a, b] }));
    vi.mocked(getDiagram).mockImplementation(async (_d, id) => ({ ...(id === "s1" ? a : b), result: null }));
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    expect(await screen.findByRole("heading", { level: 3, name: "Slide 1" })).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: /Slide 1, box 1: Photograph/ })).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Next slide that is not accessible yet" })[0]);
    expect(await screen.findByRole("heading", { name: /Slide 2, box 1: Equation/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Slide 1, box 1/ })).toBeNull();
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Slide 2"));
  });

  it("a circuit card shows the original and the circuit drawn from what was read side by side", async () => {
    const box = diagram({ diagram_id: "cc", has_crop: true });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [box] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...box, result: { json_data: halfAdder as never, title: "Half adder", short_alt: "A.", summary: "## S\nAdds." } });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const { container } = at("/lecture-decks/d1");
    const card = await screen.findByRole("article");
    expect(await within(card).findByText("From the slide")).toBeTruthy();
    expect(within(card).getByText("Drawn from what was read")).toBeTruthy();
    expect(within(card).getByRole("img", { name: /(Circuit diagram drawn from|Tactile graphic of) the circuit we read/ })).toBeTruthy();
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  it("Go to the first box opens review on that box's slide, not the slide that was showing", async () => {
    const far = diagram({ diagram_id: "far", page: 4, kind: "photograph", status: "draft", has_result: false, has_crop: true, short_alt: null });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "overview", diagrams: [far] }));
    vi.mocked(getDiagram).mockResolvedValue({ ...far, result: null });
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Go to the first box that is not accessible yet" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("box-far"));
    expect(screen.getByRole("heading", { level: 3, name: "Slide 4" })).toBeTruthy();
  });

  it("the share step says which boxes are not figures yet, so students will not see them", async () => {
    const circuit = diagram({ diagram_id: "c9", kind: "circuit", status: "done", has_result: true });
    const ok = diagram({ diagram_id: "k", kind: "photograph", status: "confirmed", flowchart_id: "f1", short_alt: "A heart.", has_result: true });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "overview", diagrams: [circuit, ok] }));
    vi.mocked(getDiagram).mockImplementation(async (_d, id) => ({ ...(id === "c9" ? circuit : ok), result: null }));
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    expect(await screen.findByText(/1 box is not accessible yet, so students will not see it/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Go to the first box that is not accessible yet" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("box-c9"));
    expect(screen.getByText("Read, but not accessible yet: it needs a long description.")).toBeTruthy();
  });

  it("the share step warns about figures with no alt text", async () => {
    const bare = diagram({ diagram_id: "n", kind: "photograph", status: "confirmed", flowchart_id: "f1", short_alt: "", has_result: true });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "overview", diagrams: [bare] }));
    at("/lecture-decks/d1");
    expect(await screen.findByText(/1 of 1 figure has no alt text/)).toBeTruthy();
  });

  it("the share step says how many figures still use the model's drafted alt text, and goes to the first", async () => {
    const same = diagram({ diagram_id: "a", kind: "photograph", status: "confirmed", flowchart_id: "f1", short_alt: "Draft.", draft_short_alt: "Draft.", has_result: true });
    const edited = diagram({ diagram_id: "b", kind: "photograph", status: "confirmed", flowchart_id: "f2", short_alt: "Mine.", draft_short_alt: "Draft.", has_result: true });
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "overview", diagrams: [same, edited] }));
    vi.mocked(getDiagram).mockImplementation(async (_d, id) => ({ ...(id === "a" ? same : edited), result: null }));
    vi.mocked(diagramImage).mockResolvedValue("data:image/png;base64,iVBORw0KGgo=");
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    expect(await screen.findByText(/1 of 2 figures still use the model's drafted alt text\. Check it against the slide\./)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Go to the first one" }));
    expect(await screen.findByRole("heading", { level: 2, name: "Review" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.id).toBe("box-a"));
  });

  it("reads each box once, three at a time, whether started from Read all or a card", async () => {
    const drafts = [1, 2, 3, 4].map((n) =>
      diagram({ diagram_id: `g${n}`, status: "draft", has_result: false, attempts: 0, attempts_left: 2 })
    );
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: drafts }));
    vi.mocked(getDiagram).mockImplementation(async (_d, id) => ({ ...drafts.find((d) => d.diagram_id === id)!, result: null }));
    const reads = new Map<string, () => void>();
    vi.mocked(readBox).mockImplementation(
      (_d, id) => new Promise((resolve) => reads.set(id, () => resolve({ diagram_id: id })))
    );
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Read the 4 boxes not read yet" }));
    await waitFor(() => expect(readBox).toHaveBeenCalledTimes(3));

    // The fourth box is waiting its turn: its own Read button can't start a second read.
    const fourth = screen.getAllByRole("article")[3];
    await user.click(within(fourth).getByRole("button", { name: "Read this box" }));
    expect(readBox).toHaveBeenCalledTimes(3);

    reads.get("g1")!();
    await waitFor(() => expect(readBox).toHaveBeenCalledTimes(4));
    for (const id of ["g2", "g3", "g4"]) reads.get(id)!();
    await waitFor(() => expect(screen.getByText(/^Done reading\./)).toBeTruthy());
    expect(vi.mocked(readBox).mock.calls.map((c) => c[1]).sort()).toEqual(["g1", "g2", "g3", "g4"]);
  });

  it("a circuit card saves a correction by itself and becomes its own figure, with no buttons for it", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [diagram()] }));
    const full = {
      ...diagram(),
      result: { json_data: halfAdder as never, title: "Half adder", short_alt: "Read alt.", summary: "## Purpose\nAdds." },
    };
    vi.mocked(getDiagram).mockResolvedValue(full);
    vi.mocked(updateDiagram).mockResolvedValue(full);
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: { ...full, status: "confirmed", flowchart_id: "f9" }, flowchart_id: "f9", created: true });
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const card = await screen.findByRole("article", { name: /Slide 1, box 1/ });
    const alt = (await within(card).findByLabelText("Alt text")) as HTMLTextAreaElement;
    expect(within(card).queryByRole("button", { name: /^(Confirm|Save corrections)$/ })).toBeNull();
    expect(within(card).queryByLabelText("I checked this circuit against the slide")).toBeNull();
    await user.clear(alt);
    await user.type(alt, "My better alt text.");
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "g1"), { timeout: 5000 });
    expect(vi.mocked(updateDiagram).mock.calls.at(-1)![2]).toMatchObject({ short_alt: "My better alt text." });
    }, 12000);

  it("says the description may be out of date after the netlist is corrected by hand", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [diagram()] }));
    const full = {
      ...diagram(),
      result: { json_data: halfAdder as never, title: "Half adder", short_alt: "Read alt.", summary: "## Purpose\nAdds." },
    };
    vi.mocked(getDiagram).mockResolvedValue(full);
    vi.mocked(updateDiagram).mockResolvedValue(full);
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    const card = await screen.findByRole("article", { name: /Slide 1, box 1/ });
    await user.click(await within(card).findByText("Correct the circuit (netlist)"));
    await user.type(within(card).getByLabelText("Netlist"), " ");
    await user.click(within(card).getByRole("button", { name: "Save the circuit" }));
    expect(await within(card).findByText(/may still describe the old\s+circuit/)).toBeTruthy();
  });

  it("stops finding figures when the page is left", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck());
    vi.mocked(findCircuits).mockReturnValue(new Promise(() => undefined));
    const user = userEvent.setup();
    const { unmount } = at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Find figures with AI" }));
    await waitFor(() => expect(findCircuits).toHaveBeenCalledTimes(3));
    const signals = vi.mocked(findCircuits).mock.calls.map((c) => (c[2] as { signal: AbortSignal }).signal);
    unmount();
    expect(signals.every((sig) => sig.aborted)).toBe(true);
    expect(findCircuits).toHaveBeenCalledTimes(3); // the other two slides never start
  });

  it("keeps focus on the delete controls, then on the message after the deck is deleted", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "overview" }));
    vi.mocked(deleteDeck).mockResolvedValue({ diagrams_kept_private: 2 } as never);
    const user = userEvent.setup();
    at("/lecture-decks/d1");
    await user.click(await screen.findByRole("button", { name: "Delete this deck…" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep it" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Delete this deck…" }));

    await user.click(screen.getByRole("button", { name: "Delete this deck…" }));
    await user.click(screen.getByRole("button", { name: "Delete the deck" }));
    const message = await screen.findByText(/^Deleted\. 2 confirmed figures stay/);
    expect(document.activeElement).toBe(message);
  });

  it("a circuit with nothing written starts from the circuit's own description, then saves and confirms by itself", async () => {
    vi.mocked(getDeck).mockResolvedValue(deck({ stage: "review", diagrams: [diagram({ diagram_id: "e" })] }));
    vi.mocked(getDiagram).mockResolvedValue({
      ...diagram({ diagram_id: "e" }),
      result: { json_data: halfAdder as never, title: "", short_alt: "", summary: "" },
    });
    vi.mocked(updateDiagram).mockResolvedValue({ ...diagram({ diagram_id: "e" }), result: null });
    vi.mocked(confirmDiagram).mockResolvedValue({ diagram: diagram({ diagram_id: "e", status: "confirmed", flowchart_id: "f9" }), flowchart_id: "f9", created: true });
    at("/lecture-decks/d1");
    const card = await screen.findByRole("article", { name: /Slide 1, box 1/ });
    await waitFor(() => expect((within(card).getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("Half adder: XOR and AND gates."));
    await waitFor(() => expect(confirmDiagram).toHaveBeenCalledWith("d1", "e"), { timeout: 5000 });
  });
});

describe("/d/:slug", () => {
  it("lists each shared figure by slide, with its type, alt text and a link to its page", async () => {
    vi.mocked(getPublicDeck).mockResolvedValue({
      title: "Week 3",
      slides: 12,
      updated_at: null,
      diagrams: [
        { diagram_id: "g1", page: 4, kind: "circuit", title: "Half adder", short_alt: "XOR and AND.", public_slug: "abc", image_endpoint: null },
        { diagram_id: "g3", page: 4, kind: "photograph", title: "Heart", short_alt: "A heart in section.", public_slug: "ghi", image_endpoint: null },
        { diagram_id: "g2", page: 7, kind: "table", title: null, short_alt: null, public_slug: "def", image_endpoint: null },
      ],
    });
    at("/d/xyz");
    expect(await screen.findByRole("heading", { level: 1, name: "Week 3" })).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Slide 4", "Slide 7"]);
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Half adder", "Heart", "Table on slide 7"]);
    // An obvious link to the accessible versions, named for the figure it belongs to.
    expect(screen.getByRole("link", { name: "Open the accessible versions: Half adder" }).getAttribute("href")).toBe("/p/abc");
    expect(screen.getByRole("link", { name: "Open the accessible versions: Table on slide 7" }).getAttribute("href")).toBe("/p/def");
    expect(screen.getByText("XOR and AND.")).toBeTruthy();
    expect(screen.getByText("A heart in section.")).toBeTruthy();
    expect(screen.getByText("Photograph")).toBeTruthy();
    expect(screen.getByText(/^3 figures from 12 slides/)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the student's own notes under each figure, and has 'Include my notes' for the bundle", async () => {
    const store = new Map<string, string>([
      ["stem-access:notes:abc", JSON.stringify([{ note_id: "n1", target_key: "gate:U1", target_label: "XOR gate", body: "Sum bit" }])],
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    });
    try {
      vi.mocked(getPublicDeck).mockResolvedValue({
        title: "Week 3",
        slides: 12,
        updated_at: null,
        diagrams: [
          { diagram_id: "g1", page: 4, kind: "circuit", title: "Half adder", short_alt: "XOR and AND.", public_slug: "abc", image_endpoint: null },
          { diagram_id: "g2", page: 7, kind: "table", title: "Truth table", short_alt: "A table.", public_slug: "def", image_endpoint: null },
        ],
      });
      at("/d/xyz");
      expect(await screen.findByRole("heading", { level: 4, name: "My notes (1)" })).toBeTruthy();
      expect(screen.getByText("XOR gate:").textContent).toBe("XOR gate: ");
      expect(screen.getByText(/Sum bit/)).toBeTruthy();
      // Only the figure that has a note shows the list.
      expect(screen.getAllByRole("heading", { level: 4 })).toHaveLength(1);
      const user = userEvent.setup();
      await user.click(screen.getByText(/Download lecture study bundle/));
      expect((screen.getByLabelText("Include my notes") as HTMLInputElement).checked).toBe(true);
      expect((screen.getByLabelText("Include source files") as HTMLInputElement).checked).toBe(true);
      // Markdown is the usual format until the student chooses another one.
      expect(screen.getByRole("button", { name: "Markdown bundle (.zip) (your usual)" })).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the accessible page has no axe violations", async () => {
    vi.mocked(getPublicDeck).mockResolvedValue({
      title: "Week 3",
      slides: 12,
      updated_at: null,
      diagrams: [
        { diagram_id: "g1", page: 4, kind: "circuit", title: "Half adder", short_alt: "XOR and AND.", public_slug: "abc", image_endpoint: null },
        { diagram_id: "g2", page: 7, kind: "equation", title: null, short_alt: "The quadratic formula.", public_slug: "def", image_endpoint: null },
      ],
    });
    const { container } = at("/d/xyz");
    await screen.findByRole("heading", { level: 1, name: "Week 3" });
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  it("explains a link that isn't shared, and a server that can't answer differently", async () => {
    vi.mocked(getPublicDeck).mockRejectedValue(new ApiError(404, "404 Not Found", { error: "Not found" }));
    at("/d/nope");
    expect((await screen.findByRole("alert")).textContent).toMatch(/isn't shared/);
    cleanup();

    vi.mocked(getPublicDeck).mockRejectedValue(new ApiError(503, "503 Service Unavailable", null));
    at("/d/nope");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn't be loaded just now/);
    expect(alert.textContent).not.toMatch(/isn't shared/);
  });

  it("puts the page title back when the student leaves", async () => {
    document.title = "StemAccess";
    vi.mocked(getPublicDeck).mockResolvedValue({ title: "Week 3", slides: 12, updated_at: null, diagrams: [] });
    const { unmount } = at("/d/week3");
    await waitFor(() => expect(document.title).toBe("Week 3 – figures"));
    unmount();
    expect(document.title).toBe("StemAccess");
  });
});

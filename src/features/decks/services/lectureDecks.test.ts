// The lecture deck calls: what is sent, what is refused before sending, and the small helpers.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../../../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/api")>()),
  apiFetch: vi.fn(),
  apiUpload: vi.fn(),
  publicFetch: vi.fn(),
}));

import { ApiError, apiFetch, apiUpload } from "../../../lib/api";
import {
  applyResync,
  checkDeckFile,
  checkDeckLink,
  createDeckFromFile,
  createDeckFromLink,
  missingParts,
  runLimited,
  saveBoxes,
  slideList,
} from "./lectureDecks";

beforeEach(() => vi.clearAllMocks());

const pdf = (size = 10, name = "week3.pdf", type = "application/pdf") =>
  new File([new Uint8Array(size)], name, { type });

describe("checking what is added", () => {
  it("takes a PDF and refuses other files, empty files and big files", () => {
    expect(checkDeckFile(pdf())).toBeNull();
    expect(checkDeckFile(null)).toMatch(/Choose a PDF/);
    expect(checkDeckFile(pdf(0))).toMatch(/empty/);
    expect(checkDeckFile(pdf(10, "notes.pptx", "application/vnd.ms-powerpoint"))).toMatch(/not a PDF/);
    expect(checkDeckFile(pdf(21 * 1024 * 1024))).toMatch(/over 20 MB/);
  });

  it("takes full http(s) links only", () => {
    expect(checkDeckLink("https://docs.google.com/presentation/d/abc/edit")).toBeNull();
    expect(checkDeckLink("")).toMatch(/Paste a link/);
    expect(checkDeckLink("docs.google.com/abc")).toMatch(/full link/);
    expect(checkDeckLink("ftp://example.org/a.pdf")).toMatch(/https/);
  });
});

describe("requests", () => {
  it("sends an upload as multipart with the title, and a link as JSON", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ deck_id: "d1" });
    await createDeckFromFile(pdf(), " Week 3 ");
    const [path, form] = vi.mocked(apiUpload).mock.calls[0];
    expect(path).toBe("/lecture-decks");
    expect((form as FormData).get("title")).toBe("Week 3");
    expect((form as FormData).get("file")).toBeInstanceOf(File);

    vi.mocked(apiFetch).mockResolvedValue({ deck_id: "d2" });
    await createDeckFromLink(" https://example.org/w3.pdf ", "");
    expect(vi.mocked(apiFetch).mock.calls[0][1]).toMatchObject({
      method: "POST",
      json: { url: "https://example.org/w3.pdf" },
    });
  });

  it("saves boxes with their figure ids and asks for confirmation only when checked", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ page: 2, status: "found", diagrams: [] });
    await saveBoxes("d1", 2, [{ diagram_id: "x", box: [1, 2, 300, 400] }, { box: [10, 10, 50, 50] }]);
    expect(vi.mocked(apiFetch).mock.calls[0]).toEqual([
      "/lecture-decks/d1/slides/2/boxes",
      { method: "PUT", json: { boxes: [{ diagram_id: "x", box: [1, 2, 300, 400] }, { box: [10, 10, 50, 50] }] } },
    ]);
    await saveBoxes("d1", 2, [], true);
    expect(vi.mocked(apiFetch).mock.calls[1][1]).toMatchObject({ json: { boxes: [], confirm: true } });
  });

  it("sends the mapping without how each slide was matched", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ find_on: [] });
    await applyResync("d1", [{ old: 1, new: 2, changed: false, match: "exact" }], [5]);
    expect(vi.mocked(apiFetch).mock.calls[0][1]).toMatchObject({
      json: { mapping: [{ old: 1, new: 2, changed: false }], find_on: [5] },
    });
  });
});

describe("helpers", () => {
  it("reads what a refused confirm says is missing", () => {
    const e = new ApiError(409, "409 Conflict", { error: "x", missing: ["short_alt", "summary"] });
    expect(missingParts(e)).toEqual(["short_alt", "summary"]);
    expect(missingParts(new ApiError(400, "400", { error: "x" }))).toBeNull();
    expect(missingParts(new Error("x"))).toBeNull();
  });

  it("works on at most the given number at once, and a failure doesn't stop the rest", async () => {
    let running = 0;
    let most = 0;
    const done: number[] = [];
    await runLimited([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      if (n === 2) throw new Error("no");
      done.push(n);
    });
    expect(most).toBe(3);
    expect(done.sort()).toEqual([1, 3, 4, 5, 6, 7]);
  });

  it("lists slides in words", () => {
    expect(slideList([])).toBe("No slides");
    expect(slideList([4])).toBe("Slide 4");
    expect(slideList([2, 5, 7])).toBe("Slides 2, 5 and 7");
  });
});

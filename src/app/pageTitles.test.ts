import { describe, expect, it } from "vitest";
import indexHtml from "../../index.html?raw";
import appRoutesSource from "./AppRoutes.tsx?raw";
import { HOME_TITLE, NOT_FOUND_TITLE, formatPageTitle, pageTitleFor } from "./pageTitles";

describe("pageTitleFor", () => {
  it("keeps the home page title unchanged", () => {
    expect(indexHtml).toContain(`<title>${HOME_TITLE}</title>`);
    expect(pageTitleFor("/")).toBe(HOME_TITLE);
  });

  it("gives routes distinct page-first titles", () => {
    expect(pageTitleFor("/about")).toBe(formatPageTitle("About"));
    expect(pageTitleFor("/resources")).toBe(formatPageTitle("Accessibility resources"));
    expect(pageTitleFor("/browse")).toBe(formatPageTitle("Browse public STEM images"));
    expect(pageTitleFor("/try")).toBe(formatPageTitle("Try it"));
  });

  it("matches parameterized and nested routes", () => {
    expect(pageTitleFor("/p/25db9b236623")).toBe(formatPageTitle("Shared STEM image"));
    expect(pageTitleFor("/p/25db9b236623/json")).toBe(formatPageTitle("STEM image data (JSON)"));
    expect(pageTitleFor("/editor/abc")).toBe(formatPageTitle("STEM image editor"));
    expect(pageTitleFor("/decks/new")).toBe(formatPageTitle("Upload a slide deck"));
    expect(pageTitleFor("/decks/42")).toBe(formatPageTitle("Slide deck results"));
    expect(pageTitleFor("/lecture-decks/42")).toBe(formatPageTitle("Lecture deck"));
  });

  it("allows a trailing slash and marks unknown routes", () => {
    expect(pageTitleFor("/about/")).toBe(formatPageTitle("About"));
    expect(pageTitleFor("/not-a-route")).toBe(NOT_FOUND_TITLE);
    expect(pageTitleFor("/about/extra")).toBe(NOT_FOUND_TITLE);
  });

  it("has a title for every route declared in AppRoutes", () => {
    const paths = [...appRoutesSource.matchAll(/path="([^"]+)"/g)]
      .map((match) => match[1])
      .filter((path) => path !== "*");

    expect(paths.length).toBeGreaterThan(10);
    for (const path of paths) {
      const url = path.replace(/:[A-Za-z_]+/g, "x");
      expect(pageTitleFor(url), `no title for ${path}`).not.toBe(NOT_FOUND_TITLE);
    }
  });
});

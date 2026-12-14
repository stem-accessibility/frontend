import { describe, expect, it } from "vitest";
import { exampleRepresentationsPath } from "./exampleLinks";

describe("exampleRepresentationsPath", () => {
  it("links to the configured public STEM image", () => {
    expect(exampleRepresentationsPath("25db9b236623")).toBe("/p/25db9b236623");
  });

  it("falls back to Browse when no example is configured", () => {
    expect(exampleRepresentationsPath(undefined)).toBe("/browse");
    expect(exampleRepresentationsPath("")).toBe("/browse");
    expect(exampleRepresentationsPath("   ")).toBe("/browse");
  });

  it("trims and encodes the slug so it stays one path segment", () => {
    expect(exampleRepresentationsPath(" abc ")).toBe("/p/abc");
    expect(exampleRepresentationsPath("a/b?c")).toBe("/p/a%2Fb%3Fc");
  });
});

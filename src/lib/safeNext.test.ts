import { describe, expect, it } from "vitest";
import { safeNext } from "./safeNext";

describe("safeNext", () => {
  it("keeps a path on this site, with its query and hash", () => {
    expect(safeNext("/lecture-decks/abc?x=1#top")).toBe("/lecture-decks/abc?x=1#top");
    expect(safeNext("/")).toBe("/");
  });
  it("sends everything else to the dashboard", () => {
    for (const bad of [
      null, undefined, "", "dashboard", "https://evil.example", "http://evil.example/x", "//evil.example",
      "//evil.example/login", "/\\evil.example", "/\\/evil.example", "/\t/evil.example", "/\n/evil.example",
      "/\r/evil.example", "javascript:alert(1)", " //evil.example",
    ]) {
      expect(safeNext(bad as string | null), String(bad)).toBe("/dashboard");
    }
  });
  it("uses the fallback it is given", () => {
    expect(safeNext("//x", "/home")).toBe("/home");
  });
});

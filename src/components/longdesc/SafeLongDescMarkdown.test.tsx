// @vitest-environment jsdom
// Long descriptions come from other people. They must not load pictures from other websites or run HTML.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import ReactMarkdown from "react-markdown";
import axe from "axe-core";
import SafeLongDescMarkdown from "./SafeLongDescMarkdown";
import { safeMarkdownComponents } from "../../lib/safeMarkdown";

afterEach(cleanup);

const HOSTILE = [
  "# Heading",
  "![a diagram of a circuit](https://example.com/tracker.png)",
  "![](https://example.com/no-alt.png)",
  '<img src="https://example.com/raw.png" onerror="window.__pwned = 1">',
  "<script>window.__pwned = 1</script>",
  '<a href="javascript:window.__pwned=1">click</a>',
  '<iframe src="https://example.com"></iframe>',
  "Plain text stays.",
].join("\n\n");

describe("SafeLongDescMarkdown", () => {
  it("loads no images, scripts, frames or event handlers", () => {
    const { container } = render(<SafeLongDescMarkdown source={HOSTILE} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
    for (const a of Array.from(container.querySelectorAll("a"))) {
      expect(a.getAttribute("href") ?? "").not.toMatch(/^javascript:/i);
    }
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it("keeps the words: alt text for images, and ordinary text", () => {
    const { container } = render(<SafeLongDescMarkdown source={HOSTILE} />);
    expect(container.textContent).toContain("[Image: a diagram of a circuit]");
    expect(container.textContent).toContain("[Image not shown]");
    expect(container.textContent).toContain("Plain text stays.");
  });

  it("has no axe violations", async () => {
    const { container } = render(<SafeLongDescMarkdown source={"# Title\n\nSome *text*."} />);
    // The heading's anchor link must stay hidden from assistive technology, not become an empty link.
    expect(container.querySelector("a[href^='#']")?.getAttribute("aria-hidden")).toBe("true");
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});

describe("safeMarkdownComponents with react-markdown", () => {
  it("shows an image as its alt text", () => {
    const { container } = render(
      <ReactMarkdown components={safeMarkdownComponents}>{"![chart of sales](https://example.com/x.png)"}</ReactMarkdown>,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("[Image: chart of sales]");
  });
});

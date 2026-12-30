// The transcript builder and the repetition rules, on small accessibility trees shaped like the
// ones Chromium's Accessibility.getFullAXTree returns.
import { describe, expect, it } from "vitest";
import { announce, findRepetition, readingOrder, renderMarkdown } from "./heard.mjs";

let next = 0;
/** One AX node; children are given as nodes and linked by id. */
function ax(role, name, children = [], extra = {}) {
  const node = { nodeId: String(++next), role: { value: role }, name: { value: name ?? "" }, ...extra };
  node.childIds = children.map((c) => c.nodeId);
  for (const c of children) c.parentId = node.nodeId;
  node.all = [node, ...children.flatMap((c) => c.all)];
  return node;
}
const text = (t) => ax("StaticText", t);
const tree = (root) => root.all.map(({ all: _all, ...n }) => n);
const lines = (root) => readingOrder(tree(root)).map((l) => l.text);

describe("readingOrder", () => {
  it("reads landmarks, headings, controls with states, and blocks as one line each", () => {
    const root = ax("RootWebArea", "Page", [
      ax("main", "", [
        ax("heading", "Upload CSV", [text("Upload CSV")], { properties: [{ name: "level", value: { value: 2 } }] }),
        ax("paragraph", "", [text("Expects column names "), ax("link", "in the first row", [text("in the first row")]), text(".")]),
        ax("button", "Line", [text("Line")], { properties: [{ name: "pressed", value: { value: "true" } }] }),
        ax("generic", "", [ax("status", "", [])]), // an empty live region says nothing
      ]),
    ]);
    expect(lines(root)).toEqual([
      "main landmark",
      'heading level 2, "Upload CSV"',
      'Expects column names [link "in the first row"].',
      'button, "Line", pressed',
    ]);
  });

  it("names a region only when it has a name, and reads a table row by row", () => {
    const row = (...cells) => ax("row", "", cells.map((c) => ax("cell", "", [text(c)])));
    const root = ax("RootWebArea", "", [
      ax("region", "", [text("Unnamed regions are not announced")]),
      ax("region", "Data", [
        ax("table", "Data", [ax("rowgroup", "", [row("time", "value"), row("0", "10")])]),
      ]),
    ]);
    expect(lines(root)).toEqual([
      "Unnamed regions are not announced",
      'region "Data"',
      'table "Data", 2 rows',
      "row: time | value",
      "row: 0 | 10",
    ]);
  });

  it("reads a wrapper around one control as that control, and inline text with a link as one line", () => {
    const root = ax("RootWebArea", "", [
      ax("generic", "", [ax("button", "Use example data", [text("Use example data")])]),
      ax("generic", "", [text("Sign in to save. "), ax("link", "Sign in", [text("Sign in")])]),
    ]);
    expect(lines(root)).toEqual(['button, "Use example data"', 'Sign in to save. [link "Sign in"]']);
  });

  it("keeps a key name in text: 'Press ? for help'", () => {
    const root = ax("RootWebArea", "", [ax("paragraph", "", [text("Press "), text("?"), text(" for help.")])]);
    expect(lines(root)).toEqual(["Press ? for help."]);
  });
});

describe("announce", () => {
  it("says the description, but not when it only repeats the name", () => {
    expect(announce(ax("textbox", "Title", [], { description: { value: "Optional." } }))).toBe(
      'text field, "Title", description "Optional."'
    );
    expect(announce(ax("button", "Play", [], { description: { value: "Play" } }))).toBe('button, "Play"');
    expect(announce(ax("group", ""))).toBe("group, (no name)");
  });
});

describe("findRepetition", () => {
  const rules = (input) => findRepetition(input).map((f) => f.rule);

  it("finds a name heard again within a few lines, once per run", () => {
    const reading = [
      { text: 'region "Navigable chart"', role: "region", name: "Navigable chart" },
      { text: 'heading level 2, "Navigable chart"', role: "heading", name: "Navigable chart" },
      { text: "Explore the chart.", role: "paragraph", name: "" },
      { text: 'tree "Navigable chart"', role: "tree", name: "Navigable chart" },
      { text: 'heading level 2, "Permalink"', role: "heading", name: "Permalink" },
    ];
    const found = findRepetition({ reading });
    expect(found.map((f) => f.rule)).toEqual(["same-name-nearby"]);
    expect(found[0].message).toContain("3 times in 4 lines");
  });

  it("reports a label read before its control under its own rule only", () => {
    const reading = [
      { text: "Chart title", role: "LabelText", name: "" },
      { text: 'text field, "Chart title"', role: "textbox", name: "Chart title" },
    ];
    expect(rules({ reading })).toEqual(["label-then-control"]);
  });

  it("finds unnamed Tab stops and several stops with the same name", () => {
    const tab = [
      { role: "group", name: "" },
      { role: "link", name: "Download" },
      { role: "link", name: "Download" },
    ];
    expect(rules({ tab })).toEqual(["unnamed-focus-stop", "same-name-stops"]);
  });

  it("finds a sentence heard twice during one action, not counting speech cancelled at once", () => {
    const events = [
      { action: "Play", kind: "speech", text: 'Column "v" is mapped to pitch.' },
      { action: "Play", kind: "speech", text: "The v is mapped to pitch." },
      { action: "Play", kind: "live", text: "Stopped." },
      { action: "Play", kind: "speech", text: "Playback has stopped now.", cancelled: true },
      { action: "Play", kind: "live", text: "Playback has stopped now." },
    ];
    const found = findRepetition({ events });
    expect(found.map((f) => f.rule)).toEqual(["heard-twice"]);
    expect(found[0].message).toContain("v is mapped to pitch");
  });

  it("finds a description that is also on the page as text", () => {
    const reading = [
      { text: "Optional. These words are used in the chart.", role: "paragraph", name: "" },
      { text: "…", role: "textbox", name: "Chart title", desc: "Optional. These words are used in the chart." },
    ];
    expect(rules({ reading })).toEqual(["description-also-text"]);
  });
});

describe("renderMarkdown", () => {
  it("numbers the lines and groups the findings by rule", () => {
    const md = renderMarkdown({
      title: "T",
      url: "/t",
      browser: "Chrome",
      reading: [{ text: "a" }, { text: "b" }],
      tab: [],
      events: [{ action: "Play", kind: "speech", ms: 1200, text: "The  time  is mapped" }],
      findings: [{ rule: "long-line", where: "reading 1", message: "Long." }],
    });
    expect(md).toContain("1. a\n2. b");
    expect(md).toContain("## Heard during: Play");
    expect(md).toContain("1.2 s, speech: The time is mapped");
    expect(md).toContain("### long-line (1)");
  });
});

// What a screen reader would say, from Chromium's accessibility tree (the names, roles, states and
// descriptions the browser hands to screen readers), and checks for repetition in it. Pure: no
// browser here; e2e/heard/run.mjs captures the tree and the announcements and calls these.
//
// The wording is ours, not NVDA's, VoiceOver's or JAWS's: each line says the role, the name, the
// states and the description, as a screen reader would announce them. Real screen readers add their
// own words ("clickable", "out of list") and differ from each other.

/** Roles announced as one line, without reading what is inside (their name already holds it). */
const LEAF = new Set([
  "button", "link", "heading", "textbox", "searchbox", "combobox", "checkbox", "radio", "switch",
  "slider", "spinbutton", "img", "image", "menuitem", "menuitemcheckbox", "menuitemradio", "tab",
  "option", "application", "math", "meter", "progressbar", "treeitem", "ListMarker",
]);
/** Containers announced when the reader enters them. Region and form only when named. */
const LANDMARK = {
  main: "main landmark", navigation: "navigation landmark", banner: "banner landmark",
  contentinfo: "content information landmark", complementary: "complementary landmark",
  search: "search landmark", region: "region", form: "form",
};
const NAMED_GROUP = new Set([
  "group", "figure", "dialog", "alertdialog", "article", "radiogroup", "toolbar", "tablist", "menu",
  "tree", "listbox", "grid", "treegrid",
]);
const LIVE = new Set(["status", "alert", "log", "marquee", "timer"]);
/** Blocks read as one line of text (with inline links and buttons in their place). */
const BLOCK = new Set([
  "paragraph", "LabelText", "listitem", "cell", "gridcell", "columnheader", "rowheader", "caption",
  "blockquote", "definition", "term", "figcaption", "code", "Pre", "DescriptionListTerm",
  "DescriptionListDetail",
]);
/** Roles that hold text inline (read in the same line as their neighbours). */
const INLINE = new Set([
  "StaticText", "InlineTextBox", "generic", "none", "presentation", "LineBreak", "emphasis",
  "strong", "mark", "subscript", "superscript", "time", "abbr", "deletion", "insertion", "code",
]);

const WORDS = {
  textbox: "text field", searchbox: "search field", combobox: "combo box", checkbox: "check box",
  radio: "radio button", spinbutton: "spin button", img: "graphic", image: "graphic",
  menuitem: "menu item", menuitemcheckbox: "menu item check box", menuitemradio: "menu item radio",
  treeitem: "tree item", progressbar: "progress bar", listbox: "list box", radiogroup: "radio group",
  tablist: "tab list", alertdialog: "alert dialog", ListMarker: "bullet",
};

export const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
/** Text joined from pieces: no space before closing punctuation or after an opening bracket. */
// (Not before ? or !, which can be a key's name: "Press ? for help".)
const tidy = (s) => clean(s).replace(/\s+([,.;:)\]])/g, "$1").replace(/([([])\s+/g, "$1");
const val = (v) => (v && typeof v === "object" && "value" in v ? v.value : v);
const roleOf = (n) => String(val(n.role) ?? "");
const nameOf = (n) => clean(val(n.name));
const descOf = (n) => clean(val(n.description));
const prop = (n, key) => val((n.properties ?? []).find((p) => p.name === key)?.value);

/** The states a screen reader says after the name. */
export function statesOf(node) {
  const out = [];
  const pressed = prop(node, "pressed");
  if (pressed === "true" || pressed === true) out.push("pressed");
  if (pressed === "mixed") out.push("half pressed");
  const checked = prop(node, "checked");
  if (checked === "true" || checked === true) out.push("checked");
  else if (checked === "false" || checked === false) out.push("not checked");
  else if (checked === "mixed") out.push("half checked");
  const expanded = prop(node, "expanded");
  if (expanded === true) out.push("expanded");
  if (expanded === false) out.push("collapsed");
  if (prop(node, "selected") === true && roleOf(node) !== "option") out.push("selected");
  if (prop(node, "disabled") === true) out.push("unavailable");
  if (prop(node, "required") === true) out.push("required");
  if (prop(node, "invalid") && prop(node, "invalid") !== "false") out.push("invalid entry");
  if (prop(node, "readonly") === true) out.push("read only");
  return out;
}

/** "heading level 2", "button", "combo box"… */
export function roleWords(node) {
  const role = roleOf(node);
  if (role === "heading") return `heading level ${prop(node, "level") ?? "?"}`;
  return WORDS[role] ?? role;
}

/** One announced line: role, name, states, value and description. */
export function announce(node) {
  const role = roleOf(node);
  const parts = [roleWords(node)];
  const name = nameOf(node);
  parts.push(name ? `"${name}"` : "(no name)");
  const states = statesOf(node);
  if (states.length) parts.push(states.join(", "));
  const value = clean(val(node.value));
  if (value && value !== name && role !== "option") parts.push(`value "${value}"`);
  const desc = descOf(node);
  if (desc && desc !== name) parts.push(`description "${desc}"`);
  return parts.join(", ");
}

/**
 * The page in reading order (a screen reader's browse mode, read from the top): one entry per line
 * a listener hears, `{ text, role, name, desc }`.
 */
export function readingOrder(nodes) {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const root = nodes.find((n) => !n.parentId) ?? nodes[0];
  const out = [];
  const push = (text, node) => out.push({ text, role: node ? roleOf(node) : "", name: node ? nameOf(node) : "", desc: node ? descOf(node) : "" });
  const kids = (n) => (n.childIds ?? []).map((id) => byId.get(id)).filter(Boolean);

  // The text of a block, or null when it holds another block (then it is read part by part).
  const inline = (n) => {
    if (n.ignored) {
      const parts = kids(n).map(inline);
      return parts.includes(null) ? null : parts.filter(Boolean).join(" ");
    }
    const role = roleOf(n);
    if (role === "StaticText") return nameOf(n);
    if (role === "InlineTextBox") return "";
    if (role === "link" || (LEAF.has(role) && role !== "heading")) return `[${roleWords(n)} "${nameOf(n)}"]`;
    if (!INLINE.has(role)) return null;
    const parts = kids(n).map(inline);
    return parts.includes(null) ? null : parts.filter(Boolean).join(" ");
  };

  const walk = (n) => {
    if (!n) return;
    const role = roleOf(n);
    if (n.ignored || role === "RootWebArea" || role === "WebArea") return kids(n).forEach(walk);
    if (LEAF.has(role)) return push(announce(n), n);
    if (LIVE.has(role)) {
      const text = tidy(kids(n).map((k) => inline(k) ?? textOf(k)).join(" "));
      if (text) push(`${role}: ${text}`, n);
      return;
    }
    if (role in LANDMARK && (nameOf(n) || (role !== "region" && role !== "form"))) {
      push(`${LANDMARK[role]}${nameOf(n) ? ` "${nameOf(n)}"` : ""}`, n);
      return kids(n).forEach(walk);
    }
    if (role === "list" || role === "table" || role === "grid") {
      const want = role === "list" ? "listitem" : "row";
      const count = descendants(n, want, new Set(["list", "table", "grid"])).length;
      push(`${roleWords(n)}${nameOf(n) ? ` "${nameOf(n)}"` : ""}, ${count} ${role === "list" ? "items" : "rows"}`, n);
      return kids(n).forEach(walk);
    }
    if (role === "row") {
      // A screen reader reading down a table says a row's cells in order.
      const cells = descendants(n, null, new Set(), (k) => ["cell", "gridcell", "columnheader", "rowheader"].includes(roleOf(k)));
      const text = cells.map((c) => tidy(kids(c).map((k) => inline(k) ?? textOf(k)).join(" "))).join(" | ");
      if (text) push(`row: ${text}`, n);
      return;
    }
    if (NAMED_GROUP.has(role) && nameOf(n)) {
      push(`${roleWords(n)} "${nameOf(n)}"${descOf(n) ? `, description "${descOf(n)}"` : ""}`, n);
      return kids(n).forEach(walk);
    }
    if (BLOCK.has(role)) {
      const text = tidy(kids(n).map(inline).join(" "));
      if (!kids(n).map(inline).includes(null)) {
        if (text) push(role === "listitem" ? `list item: ${text}` : text, n);
        return;
      }
    }
    if (role === "StaticText") {
      if (nameOf(n)) push(nameOf(n), n);
      return;
    }
    // A plain container holding only inline content (spans, links) is one line, as on screen.
    if (INLINE.has(role)) {
      const parts = kids(n).map(inline);
      // Only when there is text beside the controls; a wrapper around one button is not a line.
      const text = tidy(parts.join(" "));
      if (!parts.includes(null) && text.replace(/\[[^\]]*\]/g, "").trim()) {
        push(text, n);
        return;
      }
    }
    kids(n).forEach(walk);
  };

  /** Descendants with role `want` (or matching `test`), not looking inside `stop` roles. */
  const descendants = (n, want, stop, test = (k) => roleOf(k) === want) => {
    const found = [];
    const stack = [...kids(n)].reverse();
    while (stack.length) {
      const k = stack.pop();
      if (test(k)) found.push(k);
      else if (!stop.has(roleOf(k))) stack.push(...[...kids(k)].reverse());
    }
    return found;
  };

  const textOf = (n) => (roleOf(n) === "StaticText" ? nameOf(n) : kids(n).map(textOf).join(" "));
  walk(root);
  return out;
}

const words = (s) => clean(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
const same = (a, b) => a && b && words(a).join(" ") === words(b).join(" ");
/** Sentences (or clauses) of a text, for finding a phrase heard twice. */
const sentences = (s) => clean(s).split(/(?<=[.!?])\s+/).map((x) => words(x).join(" ")).filter((x) => x.split(" ").length >= 3);

/**
 * Repetition and other verbosity, by rule. Each finding is `{ rule, where, message }`. The rules
 * find candidates; whether one is worth fixing is a judgement (see review-prompt.md).
 */
export function findRepetition({ reading = [], tab = [], events = [] }) {
  const out = [];
  const add = (rule, where, message) => out.push({ rule, where, message });

  // The same name heard again within a few lines (a region named like its heading, a table named
  // like the region around it and its caption…), reported once per run of lines.
  const key = (l) => words(l.name || l.text).join(" ").replace(/ \d+ rows?$/, "");
  const WINDOW = 4;
  for (let i = 0; i < reading.length; i++) {
    const k = key(reading[i]);
    if (!k || k.split(" ").length < 2) continue;
    const hits = [i];
    for (let j = i + 1; j < reading.length && j <= hits[hits.length - 1] + WINDOW; j++) {
      const kj = key(reading[j]);
      if (kj && (kj === k || kj.startsWith(k + " ") || k.startsWith(kj + " "))) hits.push(j);
    }
    // A label read before its control is the next rule's case.
    const labelPair = hits.length === 2 && reading[hits[0]].role === "LabelText";
    if (hits.length > 1 && !labelPair) {
      add("same-name-nearby", `reading ${hits.map((h) => h + 1).join(", ")}`, `"${reading[i].name || reading[i].text}" is heard ${hits.length} times in ${hits[hits.length - 1] - i + 1} lines (${hits.map((h) => reading[h].role || "text").join(", ")}).`);
      i = hits[hits.length - 1];
    }
  }

  reading.forEach((line, i) => {
    const next = reading[i + 1];
    if (!next) return;
    if (line.role === "LabelText" && next.name && same(line.text, next.name))
      add("label-then-control", `reading ${i + 1}-${i + 2}`, `"${next.name}" is read as text, then again as the ${next.role}'s name (usual in browse mode; only worth changing if it adds up).`);
    else if (line.text && same(line.text, next.text))
      add("same-line-twice", `reading ${i + 1}-${i + 2}`, `"${line.text}" is heard twice in a row.`);
  });

  // A description that is also read as text: heard once while reading, again with its control.
  const texts = new Set(reading.map((l) => words(l.text).join(" ")));
  const described = [...reading, ...tab].filter((l) => l.desc);
  const seenDesc = new Set();
  for (const l of described) {
    if (seenDesc.has(l.desc)) continue;
    seenDesc.add(l.desc);
    if (same(l.desc, l.name) || (l.name && words(l.desc).join(" ").includes(words(l.name).join(" "))))
      add("description-repeats-name", `"${l.name}"`, `The description of "${l.name}" repeats its name.`);
    else if (texts.has(words(l.desc).join(" ")))
      add("description-also-text", `"${l.name}"`, `The description of "${l.name}" is also on the page as text, so a reader going down the page hears it twice.`);
  }

  // Tab stops: no name, or the same name and role as another stop (ambiguous out of context).
  const counts = new Map();
  tab.forEach((stop, i) => {
    if (!stop.name) add("unnamed-focus-stop", `tab ${i + 1}`, `Tab stop ${i + 1} (${stop.role || "unknown role"}) has no name.`);
    else counts.set(`${stop.role}|${stop.name}`, [...(counts.get(`${stop.role}|${stop.name}`) ?? []), i + 1]);
  });
  for (const [key, at] of counts) {
    if (at.length > 1) {
      const [role, name] = key.split("|");
      add("same-name-stops", `tab ${at.join(", ")}`, `${at.length} tab stops are the ${role} "${name}".`);
    }
  }

  // Announcements and speech: a sentence heard more than once while one action plays out.
  const byAction = new Map();
  for (const e of events) byAction.set(e.action, [...(byAction.get(e.action) ?? []), e]);
  // The same sentence, or the same five words in a row ("value is mapped to pitch" said by a
  // description and again by the mappings), in two different announcements.
  const N = 5;
  for (const [action, list] of byAction) {
    const heard = new Map();
    list.forEach((e, idx) => {
      if (e.cancelled) return;
      const keys = new Set();
      for (const s of sentences(e.text)) {
        keys.add(s);
        const w = s.split(" ");
        for (let i = 0; i + N <= w.length; i++) keys.add(w.slice(i, i + N).join(" "));
      }
      for (const k of keys) heard.set(k, [...(heard.get(k) ?? []), { idx, kind: e.kind }]);
    });
    const reported = [];
    for (const [k, at] of [...heard].sort((x, y) => y[0].length - x[0].length)) {
      if (new Set(at.map((a) => a.idx)).size < 2) continue;
      if (reported.some((r) => r.includes(k))) continue; // already covered by a longer phrase
      reported.push(k);
      add("heard-twice", action, `"${k}" is heard ${at.length} times (${at.map((a) => a.kind).join(", ")}).`);
    }
  }

  // Long lines: a lot to listen to before the next item.
  [...reading]
    .map((l, i) => ({ i, n: words(l.text).length }))
    .filter((x) => x.n > 40)
    .sort((a, b) => b.n - a.n)
    .slice(0, 5)
    .forEach(({ i, n }) => add("long-line", `reading ${i + 1}`, `Line ${i + 1} is ${n} words long.`));

  return out;
}

/** The transcript as Markdown: reading order, tab order, what each action makes heard, findings. */
export function renderMarkdown({ title, url, browser, reading, tab, events, findings }) {
  const lines = [`# What a screen reader would say: ${title}`, ""];
  lines.push(`- Page: \`${url}\``);
  lines.push(`- Made from ${browser}'s accessibility tree by \`e2e/heard/run.mjs\`. The wording is the tool's, not a real screen reader's.`);
  lines.push("");
  lines.push("## Reading order (browse mode, from the top)", "");
  reading.forEach((l, i) => lines.push(`${i + 1}. ${l.text}`));
  lines.push("", "## Tab order (what each Tab stop announces)", "");
  tab.forEach((l, i) => lines.push(`${i + 1}. ${l.text}`));
  const actions = [...new Set(events.map((e) => e.action))];
  for (const action of actions) {
    lines.push("", `## Heard during: ${action}`, "");
    lines.push("Live-region announcements (the screen reader says these) and the page's own speech (Web Speech, spoken by the browser, over the screen reader).", "");
    for (const e of events.filter((x) => x.action === action))
      lines.push(`- ${(e.ms / 1000).toFixed(1)} s, ${e.kind}${e.region ? ` (${e.region})` : ""}: ${clean(e.text) || "(cleared)"}${e.cancelled ? " — cancelled at once, probably not heard" : ""}`);
  }
  lines.push("", "## Findings by rule", "");
  lines.push("Candidates found by simple rules (e2e/heard/heard.mjs). Some are usual screen reader behaviour; a review decides which are worth changing.");
  if (!findings.length) lines.push("", "None.");
  for (const rule of [...new Set(findings.map((f) => f.rule))]) {
    const list = findings.filter((f) => f.rule === rule);
    lines.push("", `### ${rule} (${list.length})`, "");
    for (const f of list) lines.push(`- ${f.where}: ${f.message}`);
  }
  lines.push("");
  return lines.join("\n");
}

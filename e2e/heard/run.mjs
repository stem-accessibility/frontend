// Writes what a screen reader would say on each listed page to e2e/transcripts/<name>.md:
// the page in reading order, the Tab order, and what is heard (live regions and the page's own
// speech) while scripted actions play out, then repetition found by rule (heard.mjs).
//
// Needs the dev server, as the other e2e scripts do:
//   npm run dev            (in another terminal; the pages here need no backend)
//   npm run test:heard     or: node e2e/heard/run.mjs [page names]
// Env: FRONTEND_URL (default http://localhost:5173), CHROME_PATH (default: macOS Chrome),
//      HEARD_OUT (default e2e/transcripts).
// No API calls. To ask Claude how to improve a transcript on your subscription, see README.md.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import { announce, findRepetition, readingOrder, renderMarkdown } from "./heard.mjs";

const FRONTEND = process.env.FRONTEND_URL || "http://localhost:5173";
const CHROME =
  process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = process.env.HEARD_OUT || "e2e/transcripts";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickButton(page, startsWith) {
  const found = await page.evaluate((text) => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim().startsWith(text));
    b?.click();
    return Boolean(b);
  }, startsWith);
  if (!found) throw new Error(`No button starting with "${startsWith}"`);
}

/** Wait until the page has said `text` (or `ms` pass). */
async function waitForSpeech(page, text, ms = 40_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.evaluate((t) => window.__heard.some((e) => e.kind === "speech" && e.text.includes(t)), text)) return;
    await sleep(250);
  }
}

// Each page: how to get it into the state worth reading, and actions whose announcements to record.
const PAGES = [
  {
    name: "charts",
    title: "/charts with the line example",
    path: "/charts",
    setup: async (page) => {
      await page.waitForSelector("h1", { timeout: 15_000 });
      await clickButton(page, "Use example data");
      await sleep(1500);
    },
    actions: [
      {
        name: "Play sonification, to the end",
        run: async (page) => {
          await page.evaluate(() => {
            [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Play sonification")?.focus();
          });
          await page.keyboard.press("Enter");
          await waitForSpeech(page, "Finished.");
          await sleep(500);
        },
      },
    ],
  },
];

// Recorded in the page: live-region text as it changes, and Web Speech (stubbed, so it ends at once).
function recorder() {
  window.__heard = [];
  window.__heardAction = "";
  window.__heardStart = performance.now();
  const log = (e) =>
    window.__heard.push({ ...e, action: window.__heardAction, ms: Math.round(performance.now() - window.__heardStart) });
  const synth = window.speechSynthesis;
  if (synth) {
    synth.speak = (u) => {
      log({ kind: "speech", text: u.text });
      setTimeout(() => {
        u.onend?.(new Event("end"));
      }, 20);
    };
    synth.cancel = () => {
      // An utterance cancelled right after it was queued is probably never heard.
      const last = window.__heard.findLast((e) => e.kind === "speech");
      if (last && performance.now() - window.__heardStart - last.ms < 30) last.cancelled = true;
    };
  }
  const LIVE = '[aria-live]:not([aria-live="off"]),[role="status"],[role="alert"],[role="log"]';
  const lastText = new WeakMap();
  const regionName = (el) =>
    el.getAttribute("aria-label") || el.getAttribute("role") || `aria-live=${el.getAttribute("aria-live")}`;
  const check = (node) => {
    const el = (node.nodeType === 1 ? node : node.parentElement)?.closest(LIVE);
    if (!el) return;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    if (lastText.get(el) === text) return;
    lastText.set(el, text);
    log({ kind: el.getAttribute("role") === "alert" || el.getAttribute("aria-live") === "assertive" ? "alert" : "live", region: regionName(el), text });
  };
  const start = () =>
    new MutationObserver((list) => list.forEach((m) => check(m.target))).observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  if (document.documentElement) start();
  else document.addEventListener("DOMContentLoaded", start);
}

async function tabOrder(page, client) {
  await page.evaluate(() => {
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
  });
  const stops = [];
  let first = null;
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const { result } = await client.send("Runtime.evaluate", { expression: "document.activeElement" });
    if (!result.objectId) break;
    const { node } = await client.send("DOM.describeNode", { objectId: result.objectId });
    if (node.nodeName === "BODY" || node.backendNodeId === first) break;
    first ??= node.backendNodeId;
    const { nodes } = await client.send("Accessibility.getPartialAXTree", {
      backendNodeId: node.backendNodeId,
      fetchRelatives: false,
    });
    const ax = nodes.find((n) => n.backendDOMNodeId === node.backendNodeId) ?? nodes[0];
    stops.push({
      text: announce(ax),
      role: ax.role?.value ?? "",
      name: (ax.name?.value ?? "").replace(/\s+/g, " ").trim(),
      desc: (ax.description?.value ?? "").replace(/\s+/g, " ").trim(),
    });
  }
  return stops;
}

const wanted = process.argv.slice(2);
// Chromium will not start as root (containers, CI) without --no-sandbox.
const args = process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args });
const version = await browser.version();
mkdirSync(OUT, { recursive: true });
let total = 0;
try {
  for (const def of PAGES.filter((p) => !wanted.length || wanted.includes(p.name))) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument(recorder);
    await page.goto(FRONTEND + def.path, { waitUntil: "networkidle2" });
    await def.setup(page);
    const client = await page.createCDPSession();
    await client.send("DOM.enable");
    await client.send("Accessibility.enable");
    const { nodes } = await client.send("Accessibility.getFullAXTree");
    const reading = readingOrder(nodes);
    const tab = await tabOrder(page, client);
    for (const action of def.actions) {
      await page.evaluate((name) => {
        window.__heardAction = name;
        window.__heardStart = performance.now();
      }, action.name);
      await action.run(page);
    }
    const events = (await page.evaluate(() => window.__heard)).filter((e) => e.action);
    const findings = findRepetition({ reading, tab, events });
    const md = renderMarkdown({ title: def.title, url: def.path, browser: version, reading, tab, events, findings });
    writeFileSync(join(OUT, `${def.name}.md`), md);
    console.log(`${def.name}: ${reading.length} reading lines, ${tab.length} tab stops, ${events.length} announcements, ${findings.length} findings -> ${join(OUT, `${def.name}.md`)}`);
    total += findings.length;
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`${total} findings in all. They are candidates; see e2e/heard/README.md for the review.`);

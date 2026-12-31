/**
 * Writes /privacy and /terms as real HTML files in dist/, after `vite build`.
 *
 * The app is a single-page app, so without this those two addresses would send an empty page and fill it in
 * with JavaScript. People and Google's checks that read the privacy policy without running scripts need the
 * words to be in the page itself. The files use the built index.html (so the same styles and scripts load and
 * the app takes over once it runs), with the rendered page inside the root element.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router";
import { PrivacyPage, TermsPage } from "../src/pages/LegalPages";

const dist = new URL("../dist/", import.meta.url);
const template = readFileSync(new URL("index.html", dist), "utf8");

const pages = [
  { path: "privacy", title: "Privacy policy | STEM-Accessibility", Page: PrivacyPage },
  { path: "terms", title: "Terms of use | STEM-Accessibility", Page: TermsPage },
];

for (const { path, title, Page } of pages) {
  const body = renderToStaticMarkup(
    <StaticRouter location={`/${path}`}>
      <Page />
    </StaticRouter>
  );
  if (!template.includes('<div id="root"></div>')) throw new Error("index.html has no empty root element to fill");
  const html = template
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
    .replace(/<title>.*?<\/title>/s, `<title>${title}</title>`);
  mkdirSync(new URL(`${path}/`, dist), { recursive: true });
  writeFileSync(new URL(`${path}/index.html`, dist), html);
  console.log(`prerendered /${path} (${body.length} characters)`);
}

// Can a formula on a public page carry a link, a class, an id or a style? isSafeTex refuses
// \href, \class, \style and similar by name, but a blocklist cannot see every way TeX can build a
// command. The real protection is MathJax's `ui/safe` filter with SAFE_OPTIONS. These tests run
// MathJax's TeX input in node, with the packages the browser build has (tex-chtml.js and the
// ones it autoloads), through `ui/safe` with SAFE_OPTIONS, without asking isSafeTex first.
//
// Checked the same way in Chromium against the self-hosted MathJax: no formula below produced a
// link (`href` or MathJax's `data-mjx-href`), a class or id not starting with mjx-, or a style
// beyond colour, small borders and padding.
import { beforeAll, describe, expect, it } from "vitest";
import { SAFE_OPTIONS } from "./mathjax";
import { isSafeTex } from "./segments";

const PACKAGES = [
  // tex-chtml.js
  "base", "ams", "newcommand", "textmacros", "noundefined", "configmacros",
  // autoloaded by tex-chtml.js when a formula uses them
  "html", "unicode", "bbox", "enclose", "action", "color",
];

let toMathML: (tex: string) => string;

beforeAll(async () => {
  const [{ mathjax }, { TeX }, { liteAdaptor }, { RegisterHTMLHandler }, { SafeHandler }, { SerializedMmlVisitor }] =
    await Promise.all([
      import("@mathjax/src/mjs/mathjax.js"),
      import("@mathjax/src/mjs/input/tex.js"),
      import("@mathjax/src/mjs/adaptors/liteAdaptor.js"),
      import("@mathjax/src/mjs/handlers/html.js"),
      import("@mathjax/src/mjs/ui/safe/SafeHandler.js"),
      import("@mathjax/src/mjs/core/MmlTree/SerializedMmlVisitor.js"),
    ]);
  await Promise.all([
    import("@mathjax/src/mjs/input/tex/base/BaseConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/ams/AmsConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/newcommand/NewcommandConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/textmacros/TextMacrosConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/noundefined/NoUndefinedConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/configmacros/ConfigMacrosConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/html/HtmlConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/unicode/UnicodeConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/bbox/BboxConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/enclose/EncloseConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/action/ActionConfiguration.js"),
    import("@mathjax/src/mjs/input/tex/color/ColorConfiguration.js"),
  ]);
  SafeHandler(RegisterHTMLHandler(liteAdaptor()));
  const doc = mathjax.document("", {
    InputJax: new TeX({ packages: PACKAGES }),
    safeOptions: SAFE_OPTIONS,
  });
  const visitor = new SerializedMmlVisitor();
  // `end` past every state, so the safe filter (a render action) runs as it does in the page.
  toMathML = (tex) => visitor.visitTree(doc.convert(tex, { end: Infinity }));
});

/** Attributes that could link, restyle or hook into the page, as found in the MathML. */
function unsafeAttributes(mml: string): string[] {
  const found: string[] = [];
  for (const [, name, value] of mml.matchAll(/\s([a-zA-Z-]+)="([^"]*)"/g)) {
    if (name === "href" || name === "src" || name === "altimg") found.push(`${name}=${value}`);
    if ((name === "class" || name === "id") && !/^mjx-/.test(value)) found.push(`${name}=${value}`);
    if (name === "style" && /position|top|left|width|height|url|display|transform/i.test(value)) {
      found.push(`${name}=${value}`);
    }
  }
  return found;
}

const URL = "https://example.com";

describe("TeX cannot add a link, class, id or style to the page", () => {
  it.each([
    // Named directly: isSafeTex refuses these, but ui/safe removes them as well.
    `\\href{${URL}}{x}`,
    "\\href{javascript:alert(1)}{x}",
    "\\class{evil}{x}",
    "\\cssId{evil}{x}",
    "\\style{position:fixed;top:0;left:0}{x}",
    `\\mmlToken{mi}[href="${URL}"]{x}`,
    `\\text{\\href{${URL}}{x}}`,
    `\\let\\h=\\href \\h{${URL}}{x}`,
    // Built indirectly: no command name in the source that a blocklist could match.
    `\\csname href\\endcsname{${URL}}{x}`,
    `\\def\\a#1{\\hr#1}\\a{ef}{${URL}}{x}`,
    `\\newcommand{\\h}[1]{\\hr#1}\\h{ef}{${URL}}{x}`,
    `\\def\\a{\\hr}\\a ef{${URL}}{x}`,
    `\\def\\a{\\st}\\a yle{position:fixed}{x}`,
    `\\enclose{box}[style="position:fixed"]{x}`,
  ])("%s", (tex) => {
    const mml = toMathML(tex);
    expect(unsafeAttributes(mml)).toEqual([]);
  });

  it("would let a link through with MathJax's default options (why SAFE_OPTIONS sets URLs: none)", () => {
    // Guards the test itself: it must be able to see a link when one is there.
    expect(unsafeAttributes(`<mi href="${URL}">x</mi>`)).toEqual([`href=${URL}`]);
    expect(SAFE_OPTIONS.allow.URLs).toBe("none");
  });

  it("isSafeTex does not catch the indirect forms, which is why ui/safe must", () => {
    expect(isSafeTex(`\\def\\a#1{\\hr#1}\\a{ef}{${URL}}{x}`)).toBe(true);
    expect(isSafeTex(`\\csname href\\endcsname{${URL}}{x}`)).toBe(true);
    expect(isSafeTex(`\\href{${URL}}{x}`)).toBe(false);
  });
});

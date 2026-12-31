# Changelog

All notable changes to the frontend. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Entries that change the
API contract name the matching backend release.

## [Unreleased]

Needs the matching backend release (migration `0012`, `/me/preferences`, `/d/<slug>/notes`, `deck` on `/p/<slug>`).

### Added
- Account page: **How I read figures**, per-account settings with one-click presets (Standard, Focus, Listen first):
  the original figure first, alt text on or off the page (it stays the picture's alt), long description open or
  folded, a large Read aloud button and its speed, the view to open first, and the preferred download formats.
- A figure that is on a shared lecture deck has a **Back to the deck** link.
- The deck page shows the student's own **notes** under each figure, and has **Include my notes** and **Include source files**
  boxes for the study bundle.
- Study bundle downloads are a `.zip`: the document (Markdown, Word or LaTeX) and a `sources/` folder with one subfolder
  per figure holding its own source files (Mermaid, CircuiTikZ, netlist, data tables, chart JSON).
- A figure's Word and LaTeX downloads can include the student's notes (**Include my notes**).
- Notes work on a student's own copy of a figure, and the original's notes show there.

### Fixed
- Saving a note, asking a question about a figure, and importing a circuit sent their request without the JSON header, so
  the server read it as empty ("Write a note before saving"). They now send it as JSON.

### Added
- A **privacy policy** (`/privacy`) and **terms of use** (`/terms`), linked from the footer and the login page. Google asks
  for both before sign-in can be opened to everyone. The privacy policy has a **Google user data** section (what is
  accessed, how it is used, shared, protected, kept and removed, and Google's Limited Use statement). `npm run build` also
  writes both pages as plain HTML files (`dist/privacy`, `dist/terms`), so they can be read without running scripts.
- Log in and Sign up: **Continue with Google**, for anyone with a Google account (UW accounts included). Needs Google
  and Supabase set up first; see `docs/google-sign-in.md`. No backend change.
- Create: reading a picture now shows one reading view for every kind: the picture you chose, one status line
  (announced, and the reason when it fails, as an alert), a seconds counter that is not announced, and what the
  reading will make. It replaces the older plain status box.
- Create: **Find it for me.** The Image type menu now starts on "Find it for me from a picture". Choose a
  picture and press "Find the type": that button is the agreement to send the picture to an AI model (through
  OpenRouter, zero data retention), and it is asked again for every picture. The page then goes on as if you
  had chosen what it found: a flowchart, tree, binary tree or linked list goes to the image reader, a circuit
  to the circuit reader, a chart to the chart reader, each with its own notice and its own button, so nothing
  else is sent until you press it. Change the Image type if the guess is wrong. Other kinds of picture (a
  photograph, a table, an equation, an illustration) are described, which is not automatic yet; the page says
  so and links to the long description page. Choosing the type yourself works as before.
- Charts and described images are now known image types, ready for the backend's `chart` and `described`
  rows (backend 0.x, PR #16). The shared page `/p/<slug>` shows a chart with Summary, Alt text, Table,
  Visual chart, Navigable chart and Sound, and a described image with Summary and Alt text. The Browse
  type filter lists both, and Browse cards show each image's type. Charts load their chart code only when
  one is opened.
- Opening a chart or described image in the editor no longer fails to load as a flowchart: it shows the
  same views read-only, says it can't be changed in the diagram editor yet, and links back to My images
  and to the shared page. They can't be switched to or from another type.
- Page titles: every route now has a descriptive document title, and a shared STEM image uses its own
  title after loading. The home page keeps its existing title; unknown routes are titled "Page not found".
- Not done yet: making and editing charts and described images through these rows (the chart tool still
  saves through `/charts`), and the single-image Create flow. Nothing makes one of these rows yet, so
  nobody sees them until the later steps land.

### Changed
- Shared STEM image pages: the flowchart picture no longer leaves focusable nodes or controls inside
  its screen-reader-hidden region. Named Zoom in, Zoom out and Fit view controls remain in the Tab
  order outside the picture; the editor preview keeps its existing controls.
- Code layout only, no change in behaviour or addresses: code for one kind of image now lives in
  `src/features/<kind>/`. `circuits/` (editor, upload panel, views, service, types), `charts/` (pages,
  components, services, sonification, the Olli outline), `diagrams/` (flowchart, tree, binary tree, linked
  list and array: React Flow editor, Arboretum adapter, Mermaid text, views), `decks/` (lecture decks and
  the older slide-deck demo) and `described/` (the open long description pages). Shared code stays where it
  was; the image-type list and the views each type offers moved from `src/arboretum/` to `src/imageTypes/`.
- Audio Charts: when a picture of a chart arrives from Create, or is read on the page, the page now
  leads with that picture. It shows the picture, a plain seconds counter while it is read, and a list of
  what the reading will make (data table, visual chart, navigable chart, audio), each marked waiting and
  then linked when ready. Example data, the CSV upload and the specification upload move behind one
  disclosure, "Use example data, a CSV or a specification instead". The counter is not announced
  (the reading panel still announces the start and the outcome once). The page is unchanged when no
  picture is involved.

### Added
- CI (GitHub Actions): lint, unit tests, type check and build on every pull request and every push to `main`.
- Braille: a **Braille (.brf)** representation on shared pages and in the owner's preview, and
  **Braille (.brf)** in Export. The file has the title, a transcriber's note, the alt text, the long
  description and (when the tactile view is the numbered one) the tactile graphic's key, in uncontracted
  Unified English Braille, 40 cells by 25 lines, with BANA-style headings, paragraphs and nested lists. It
  is made in the browser (`src/braille/`), needs no account, and is checked against liblouis 3.29
  (`en-ueb-g1.ctb`) by 82 stored cases (`src/braille/fixtures/`; regenerate with
  `node scripts/braille-fixtures.mjs`) and, when liblouis is installed, live. CI installs liblouis.
- Tactile (flowcharts): **Download braille key (.brf)** next to the graphic, and a key table on the page.
- Tactile and Braille views: the scrollable graphic and braille pages are named regions that keyboard
  users can reach and scroll, with a solid focus ring (also on the preview's toggle). The overlap warning
  and any failed download are announced as alerts; successful downloads are announced politely.
- Math in long descriptions: write LaTeX between dollar signs (`$a^2+b^2=c^2$`, or `$$…$$` on its own
  line). The Summary view and the shared long-description page (`/ld/…`) draw it with MathJax 4: each formula is read aloud, can be explored by keyboard,
  and gives braille displays its Nemeth braille. The braille file writes math in Nemeth Code between the
  Nemeth Code indicators. Dollar signs follow Pandoc's rules, so money such as "$5 and $10" is left
  alone, math never runs across a paragraph, and `\$` is a dollar sign. Math is kept away from Markdown
  (as placeholder tokens), so emphasis, links and code around it work and a multi-line `$$…$$` stays
  whole, on the page and in the braille file. MathJax is served from this site (copied into
  `dist/mathjax/` by the build, about 21 MB including the SVG font for readers who choose SVG output in
  MathJax's menu; a page fetches only what it uses, and only when it has math), never from a CDN. If
  MathJax does not start within 20 seconds, formulas are shown as their TeX source. TeX that could add
  links, styles or oversized boxes (`\href`, `\style`, `\class`, `\bbox` and similar) is shown as source.
  MathJax's `ui/safe` filter allows no links at all (its default allows http and https), so links built
  in ways that list cannot see, such as a macro that pastes `\hr` and `ef` together, are removed too.
  Inline math is clipped to its own box, so `\kern-100em` or `\rule{300em}{1em}` cannot cover other text
  or widen the page.
  The braille download button keeps its name and is never disabled: if the math is not converted yet,
  a click says "Preparing the math. The download will start when it is ready." and downloads when it is,
  noting any math left as LaTeX. Text containing the private-use characters U+E002 and U+E003 (used
  internally for code spans) no longer crashes the braille view.
  Not yet handled: a formula longer than a braille line is divided at the end of the line, not at the
  points Nemeth prefers.
  The editor's long description explains how to write math. Credits for MathJax and the Speech Rule
  Engine (Apache 2.0) in the footer, About page and LICENSE.
- `react-markdown` is now a declared dependency (it was used but only installed through
  `@uiw/react-md-editor`).
- Charts: a **Navigable chart** view built with [Olli](https://github.com/umwelt-data/olli) (BSD 3-Clause)
  that lets screen reader users explore a chart as an outline and open its data as a table. Loaded on demand.
- Charts: a **Data table** with the uploaded values as a real HTML table.
- Charts: **Chart options** (title, axis labels, and for category charts the category order) used by the
  chart, the table and the navigable chart. The chart drawing now has a text alternative.
- Charts: upload a **Vega-Lite specification** (`.json`) to describe the chart through Olli. Its data comes
  from the file or from the uploaded CSV; web addresses in a specification are never fetched. Loaded on demand.
- Credits for Olli in the footer, README, LICENSE and About page.
- Charts: **Create permalink** now works. It saves the data, settings and any uploaded specification to your
  account (sign-in required; needs backend migrations 0005 and 0006) and gives a link that anyone can open at
  `/charts/<slug>`: the table, navigable outline, visual chart and sound, built the same way as on the
  Charts page. Editing the chart afterwards clears the old link from the page.
- Create: a **Chart from a CSV file** type that opens the Charts page with the name as its title.
- Long description builder (`/ld`): saving a link with an image now needs an account (text-only saves do
  not). The page says so before you finish, with a sign-in link that opens in a new tab so your text is not
  lost, and sends your session token so the image is saved under your account.
- Charts: **What you will hear**, a written description of the sonification beside the play button (the
  spoken introduction, how many notes and over how long, what pitch stands for, highest and lowest, start
  and end, rising or falling, and how many rows were left out), for readers who cannot hear it. Built from
  the same spec the player uses (`src/sonification/describe.ts`), including the stream length. When there
  is nothing to play it says why. The player's messages were never shown: "Playing…" is now a status that
  lasts until the sound ends, and problems are alerts. The button keeps its label and keyboard focus while
  playing. The player no longer logs on every render.
- Sonification: a visible **Stop sonification** button (named to match "Play sonification"). Before,
  pressing X was the only way to stop the sound, which left touch, switch and voice-control users
  without one. Stopping while the sonification is still being prepared keeps it from starting. Errors
  start with "Error:" in the text itself, so screen readers say it too.

### Changed
- Tactile (flowcharts): the graphic is drawn at true letter-page size (portrait or landscape, whichever
  fits better) and downloads as SVG instead of a screen-resolution PNG. Braille is drawn as dots of
  standard size and spacing (1.5 mm dots, 2.5 mm within a cell, 6.2 mm between cells) instead of
  braille characters in whatever font the browser had. Shapes are sized to hold their number, lines stop
  short of the shapes, short line labels such as "Yes" and "No" are written on the line in braille, and
  longer ones are keyed by letter. The page warns when shapes are too close to tell apart by touch.
  `html-to-image` is no longer used and is removed.
- Lint: `vendor/` (the Arboretum submodule) is no longer linted; `any` is a warning rather than an
  error; unused values named `_…` and props dropped with `{ a, ...rest }` are allowed. `npm run lint` now
  passes (warnings remain).
- CSV upload reads ordinary CSV files: a header row, any column names, blank cells, quoted commas, and
  title lines above the table. It reports how many rows and columns it loaded, or why it found none.
  Previously only one fixed layout worked and everything else produced an empty dataset.

### Fixed
- Sonification: a blank value was played as 0 (a low note) instead of being left out, and "Playing…"
  ended as soon as the sound started because the player did not wait for it to finish.
- Sonification: typing "x" in any text field on the page stopped the sound (Erie listens on the whole
  window; WCAG 2.1.4). X now stops it only while focus is on the Play or Stop button.
- Sonification: the player gave up after a fixed 30 seconds and blamed the browser, but Erie's spoken
  introduction alone can take about 20 seconds. The limit now grows with what Erie will say (read from
  its compiled queue), and the message no longer blames the browser. Stopping also stops Erie's tones:
  it called a `stop()` that Erie's sequence does not have.
- Sonification: the description rounded values to 4 significant digits, so 123,456 was "123,500". Whole
  digits are now kept, and a rounded value is said with "about". The ends of the pitch scale, which Erie
  reads aloud, no longer carry floating-point noise such as -0.30000000000000004.
- Sonification: with no time column, Erie's spoken introduction said "The __time is mapped to time",
  naming an internal field. It now says "The row order is mapped to time". The lowest and highest tones
  it plays in that introduction are announced as the data's own lowest and highest values; the pitch
  scale was padded by 5%, so data from 1 to 3 was announced as 0.9 to 3.1.
- Sonification: the spoken introduction said each mapping twice (the spec's description, then Erie's own
  "The value is mapped to pitch…"); the description is gone. Erie no longer starts every play with "To
  stop playing the sonification, press the X key."; the player's hint says how to stop. Playback now
  also stops on Escape, when focus moves to a control outside the player, and when the player leaves
  the page (it used to keep playing, and its key listeners stayed).
- Tactile (flowcharts): numbers had no braille number sign, so shape 1 read as the letter "a" and shape 10
  as "aj". Line labels were numbered from 1 again on the graphic but after the shapes in the key, so the
  label "Yes" could be 1 on paper (the same as shape 1) and 6 in the key. A one-step flowchart produced
  invalid coordinates.
- Tactile (flowcharts): a line whose arrowheads are `["none"]` (or any list without "start" or "end")
  drew an arrowhead at the end; it now draws none, as in the editor.
- Export: a failed copy or download is announced as an alert, and the Braille view and Export decide
  with one rule (`tactileViewHasKey`) whether the braille file includes the tactile key.
- Shared STEM image pages: "Loading STEM image…" is announced by screen readers (`role="status"`), and a
  load error is announced as an alert.
- Shared STEM image pages: the visual flowchart is hidden from screen readers (the text representations
  describe it), but its nodes, arrows and zoom buttons were still in the Tab order, so keyboard users landed
  on stops that screen readers could not name (axe `aria-hidden-focus`). Tab now skips the nodes and arrows.
  The Zoom in, Zoom out and Fit view buttons sit outside the hidden picture, named and in the Tab order, so
  sighted keyboard-only users can still zoom; at a zoom limit the button is marked unavailable. Mouse and
  touch panning and zooming are unchanged, and so is the editor's preview. A unit test checks that nothing
  inside the hidden picture can take focus.
- `package-lock.json` was out of sync with `package.json`, so `npm ci` failed.
- The navigable list (`NavigableList`) and the Grafari results page called React hooks after an early
  return; they would crash if their data arrived after the first render.
- Browse (`/browse`): while the list loads it says "Loading public STEM images…" instead of "No matches",
  the request gives up after 20 seconds instead of loading forever, and a failed load says why and offers
  **Try again** (focus moves to the list while it reloads).
- Column auto-mapping: the line preset no longer takes the time column as the value (which also drove the
  sonification's pitch), category presets no longer keep a stale time column, and columns chosen for an
  earlier file or preset are cleared. Sonification with no time column now uses row order.
- Page not found: the Home link is underlined, so it is not told apart from the sentence by color alone
  (WCAG 1.4.1, axe `link-in-text-block`), and it goes home without reloading the app.
- Page titles (WCAG 2.4.2): every page now has its own title, for example "About | STEM-Accessibility" or
  "Page not found | STEM-Accessibility", and a shared STEM image's page is titled with the image's name.
  Previously every page kept the home page's title, so screen reader users heard the same title everywhere.
- Home page: the three example links ("See what you get", "One STEM image. Multiple accessible
  representations" and "View example representations") opened the old AccessFlow permalink, which only shows
  "Error: Failed to fetch" since the AccessFlow backend was suspended. They now open the STEM image named by
  `VITE_EXAMPLE_SLUG` (stem-access.org: `25db9b236623`), or Browse when it is not set, so local and campus
  copies never link to an image their database lacks. They open in the same tab, like other links to
  pages on this site.

## [0.3.0] — 2026-10-11

Requires backend 0.3.0 (sharing endpoint, `image_public`, guest images, reports; migrations 0003 and 0004).

### Added
- Try it (`/try`): the same editor with no account. One public STEM image per browser, kept with a
  first-party cookie holding a random token; no uploads and no AI. Signing in moves that image into the
  account (a notice shows on the Dashboard). Guest images show a Guest label in Browse. Needs backend 0.3.0
  (migration 0004).
- Tests: `npm test` (35 unit tests) and `npm run test:e2e` (50 browser checks of Create, Markdown mode,
  autosave, sharing, Browse).

### Changed
- Export header matches the Accessibility header (same height and look) and always shows **Copy alt text**
  and **Copy QR code** chips (the QR code is copied as an image). Open it for HTML/Markdown/Text, download,
  embed code, and the QR code.
- Export moved from the shared page into the editor, as a collapsible **Export** section just below
  Accessibility. The format choice is labelled "Export as" (HTML, Markdown, Text). The shared page itself is
  now just the representations.
- Export is gone. The shared page (and the owner's Preview) now has a bar at the top: Format (HTML,
  Markdown, Text), Copy alt text, Copy long description, Download (.txt / .md / a standalone .html page),
  Copy embed code (a figure that links back to the page), and a QR code. Dashboard cards lose the Export
  button; "Open shared page" is now an **Open** button, and Preview is gone (Open covers it; for a private image it
  opens your own view).
- Toolbar on one row: sharing, Copy permalink, and Save sit in the title bar (Dashboard cards show just the
  menu, Copy permalink, and Open shared page). The source-image
  checkbox moved into the Accessibility region.
- Autosave: edits to a saved STEM image are written about two seconds after you stop (held while Markdown
  text has errors or unreadable lines, with a note saying so). Save still creates a
  new image and saves immediately.
- Accessibility header shows the title and as much of the alt text as fits (to the right edge) instead of
  "Added" and a section count. The "Applied when you first save" note is gone.
- Alt text and long description are always generated from the diagram itself (no AI call, same diagram gives
  the same text). One **Regenerate** button replaces the two AI/non-AI buttons. Status reads "Generated.
  Updates whenever you change the diagram." or "Edited. Use Regenerate to replace."
- Markdown mode says that typing re-lays out the diagram.
- One editor. The separate markdown page is gone: Create → Markdown editor now opens the editor as a new,
  unsaved STEM image in Markdown mode. The Mermaid tab is now "Markdown": text on the left, a live preview
  on the right (read in the browser, no Apply button), Insert example, array (`block-beta`) support, and
  line-level errors that keep the last good preview. Alt text and long description follow the diagram until
  you edit them, then show "Edited by you" with Regenerate. Saved images keep their existing text.
- The title chosen on the Create page now carries into the editor (it was dropped for blank canvases).
- Browse: live "Showing X of N" count; separate empty states for "nobody has shared yet" (with Create and
  About links) and "no matches" (with Clear search and filters); readable type names; search also matches
  the image type; the whole card is one click target (the title is the link), with Copy link still
  separate.
- Create: **Upload image** is available only for types drawn with arrows (flowchart, tree, binary tree,
  linked list). Array and 2D array are written as text; the page says why. The chosen image type is saved
  with the upload.
- Editor layout: the toolbar now has only View uploaded image, Visual/Mermaid, sharing, and Save.
  "Create a new STEM image", "Alt text", and Export are gone (Create is in the header, Export is on the
  Dashboard cards).
- The Accessibility section opens and closes in place and holds the image type, title, alt text, and long
  description editors. The separate "Accessibility editor" dialog and "Open accessibility editor" button are
  removed.

### Fixed
- Browse listed nothing for signed-out visitors (it used the sign-in-required request); it now uses the
  public one.
- Opening a saved STEM image no longer shows "Unsaved changes" and "Needs refresh after edits". The change
  check compared edge line styles that the canvas fills in on load. It now compares only nodes, labels,
  shapes, and which node links to which. This also makes re-pointing an arrow count as a change.
- Dashboard cards and Browse show a small sketch of the graph when a STEM image has no uploaded picture
  (before: "No preview"). Browse cards also load through the public endpoints, so they work signed out.
- The sharing control shows the shareable address (`/p/<slug>`) with Copy link. Preview on the Dashboard
  opens the shared page when there is one; `/flowchart/<id>` is the owner-only page and asks others to
  log in.

### Changed
- One sharing control ("Who can see it": Public, Anyone with the link, Only me) on each Dashboard card,
  in the editor toolbar, and in the Export dialog. It replaces the Published/Draft chip, the Publish and
  Unpublish buttons, and the "Include in public repo" checkbox. Image uploads also get "Show the source
  image on the shared page". Requires backend 0.2.0 (`PUT /flowcharts/<id>/sharing`).

### Added
- Create page (`/create`): name, image type, and who can see it (Public, Anyone with the link, Only me),
  then **Upload image**, **Markdown editor**, or (flowcharts only) **Visual editor**. Replaces the tabbed
  Upload page; Scratch is gone.
- Markdown editor (`/create/markdown`): Mermaid text on the left; on the right a live preview with the
  graph, alt text, and long description (generated without AI). Edited alt text or description stops
  regenerating and is marked "Edited by you", with a Regenerate button. Reads Mermaid flowcharts and
  `block-beta` arrays in the browser (`src/lib/mermaidText.ts`).
- "Show the source image on the shared page" checkbox for image uploads (needs backend migration 0003 and
  the `sharing` endpoint).

### Changed
- Wording: the thing you create and share is now a "STEM image" (headings, buttons, messages, About,
  exports, README). The type menu is labeled "Image type" (Flowchart, Tree, Binary tree, Linked list,
  Array, 2D array). Code names and API fields are unchanged.
- Navigation: signed-in people get Dashboard and a Create button (no Home); the brand link and `/` go to
  the dashboard. Signed-out visitors get About, Browse, and Log in. `/upload` is now `/create`, and
  `/examples` is now `/browse`; the old paths redirect.
- Dashboard search placeholder now says "Title, ID, or public slug" (title was already searched).

### Added
- Diagram types: flowchart, tree, binary tree, linked list, array and 2D array, chosen in the editor
  toolbar and stored as `flowchart_type`. The type decides which representations are offered (and
  which comes first) and which renderer draws them.
- Arboretum (https://github.com/ritesh-kanchi/Arboretum, MIT) as a submodule at `vendor/arboretum`,
  with its tree layout, intermediate representation and braille generation imported through
  `src/arboretum/vendor.ts`. Navigable, table and tactile views for data structures follow its designs.
- "Describe without AI": deterministic alt text and long description for any diagram type
  (`src/arboretum/autoDescription.ts`).
- Warnings when a diagram does not look like its chosen type.
- Credits for Arboretum and all of its authors in the footer, README, LICENSE and About page, with a
  link to the Arboretum paper (https://dl.acm.org/doi/10.1145/3772318.3791656).

### Changed
- Public and permalink pages share one `RepresentationBrowser`; tactile output uses braille labels
  for data structures with short labels and the numbered key otherwise.
- `verbatimModuleSyntax` is off so the vendored library type-checks.

### Fixed
- The editor no longer crashes on diagrams whose edges have no `id`.

### Fixed
- After creating an account, the page switches to the Log in tab and shows the "Check your email"
  confirmation message there. Before, the message was cleared (or never shown) when the tab changed.
- Automatically generated alt text and long description are now saved right after generation.
  Before, they existed only in the open page and were lost (and regenerated) on every reload.

### Added
- Editor toolbar: **Alt text** button (reads "Alt text (missing)" when empty) opens the accessibility
  editor, where alt text is generated or edited.
- "Alt text" option in the "Choose a representation" menu (published pages and permalinks): shows
  the short alt text on its own, with a copy button.

### Added
- `VITE_AUTH_MODE=dev`: run locally without a Supabase project (pairs with backend `AUTH_MODE=dev`;
  ignored in production builds).

### Changed
- Editor: a diagram with no alt text or long description now gets one automatic generation when it
  is opened (previously only the "Generate / Regenerate" button did).
- Home page: "Request a pilot" replaced by "Upload a diagram" for signed-in users and
  "Log in or sign up to upload" for everyone else.
- Contact address is now `stem-accessibility@uw.edu` (footer, login footnote, pilot button,
  ACCESSIBILITY.md).

### Changed
- Product name shown to users is now "STEM-Accessibility" (was "AccessFlow"): page title, header,
  footer, copy, README and ACCESSIBILITY.md. Internal identifiers (the `/p/` permalink host,
  export file names, the `accessflow` anchor id) are unchanged.

### Added
- `ACCESSIBILITY.md`: accessibility commitments, contributor expectations and issue-reporting
  process (adapted from the Open Source Accessibility Toolkit template).

## [0.2.0] — 2026-10-11

First public release. History was squashed to a single commit; 0.1.x tags were removed.

### Added
- `LICENSE` (University of Washington).
- Footer: contact email, source-code link and a "Submit an issue" button.

### Removed
- Study diary page (`/diary`) and its embedded Google Form.
- Google Form links: the "Request a pilot" button and login footnote now point to
  `stem-accessibility@uw.edu`. The footer's personal email was replaced with it too.

## [0.1.1] — 2026-10-11

### Added
- Sign up and password reset are available again on `/login` (the Log in / Sign up /
  Forgot tabs had been commented out). Registration is open; to close it, turn off
  "Allow new users to sign up" in Supabase.

## [0.1.0] — 2026-10-11

Deployed on Vercel against backend 0.1.0.

### Changed
- Upload page sends the Supabase access token on `/jobs/process-upload` and job
  polling (the backend now requires a login for `/jobs/*`).
- README documents local run, env vars and the Vercel deploy.

### Removed
- Tracked `.env` (it held values for a deleted Supabase project); use
  `.env.local` — see `.env.example`.

## 0.0.0 — 2026-10-11
Snapshot of `stem-accessibility/grafari` at `main`, without history.

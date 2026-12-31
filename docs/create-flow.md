> **Status (2026-12-30).** Written while the Upload and Create flows were redesigned; most of it has shipped. The open items near the end (section 8) are still open. Where this note and the code differ, the code is right.

# Create flow, with Home, Dashboard and Browse

How to mark this up: change a line, or write `?? your note` after it. Lines I am unsure of are marked
**[unsure]**; everything else is what the page does now or what we agreed. Once it reads right, I turn it into
code and tests.

How to read the text blocks: text in `quotes` is exactly what the page says today (the file is on the heading).
`[Button]` is a button, `[[Link]]` is a link, `(o)` a chosen radio, `[v]` a menu. **NEW** = not in the code yet.
Where your edits differ from the code today I say so, and leave your wording.

Plain words used here: **person** (not user), **STEM image** (not diagram), **picture** (the file they upload).

---
## 0. About page
Choosing a picture sends it to an AI model only when you select the AI option. Only providers that keep
no data are used (zero data retention). These providers are not FERPA approved. 

## Decisions since the last round
1. No second "Read ..." press; one **Upload** button on the form; one "Read chart" (no separate AI button).
2. Local models only: no AI model and no Google Cloud Vision; the footnote says some tasks are by hand.
3. AI use starts with no choice; required; the notice sits beside the choice.
4. Original image: default "keep privately"; "show on shared page" off when Visibility is Only me.
5. Slide decks: PDF and a link now, PowerPoint later.
6. **Create** (empty editor) = Name, Image type, Visibility, then `[Markdown editor]` and `[Visual editor]`. Those two buttons leave Upload.
7. After a failed look-up and a chosen type, it reads at once.
8. Copy fixes applied (Dashboard notice, Browse empty text, "people" for "disabled users").

## Accessibility of these decisions (WCAG 2.2 AA, `frontend/ACCESSIBILITY.md`)

What each decision has to do so it stays accessible. These are requirements on the code, not new wording.

1. **AI use with nothing chosen** is a radio group inside a labelled group (fieldset and legend "AI use"), marked required. If the
   person presses Upload without choosing, the group is marked invalid and its message ("Choose how AI may be used.") is the
   group's description; focus goes to the first radio.
2. **Several things missing at once** (name, AI use): show one short list at the top of the form ("Required decisions"
   with a link to each field), move focus to it, and mark each field invalid with its own message. Not only the first field.
3. **The footnote `*`** is not just a symbol: the "local models only" choice is described by the footnote text
   (`aria-describedby`), so a screen reader reads it with the choice. The asterisk is not the only link.
4. **"Show on shared page" when Visibility is Only me:** a disabled radio cannot be reached or explain itself. Keep it in the list,
   `aria-disabled`, with the reason as its description: "Only available when the image is public or has a link." It stays
   reachable by keyboard and does not change the choice.
5. **Automatic when local models only:** same rule. Leave the option in the menu with the reason beside the menu:
   "Finding the type needs an AI model, so choose the type yourself." Focus moves to Image type, as decided.
6. **Progress after Upload:** one status line, announced, that changes as it goes ("Looking at adder.png…", then "Reading the
   circuit…"), and a failure is announced as an alert with where focus goes. When the Editor opens, focus goes to its
   heading so the person knows the page changed.
7. **The two top buttons:** `Upload a single image` and `Upload a whole slide deck` open a file chooser. Their names say what they accept
   (the deck one: "PDF"; the single one: "PNG, JPEG or WebP"), through the button's description, since the chooser itself is
   not announced before it opens. The link option for a deck stays on the deck page and is a normal text field.
8. **Dashboard empty state** is a real sentence plus a link styled as a button, in the heading order after "My STEM images".
9. **Colour and contrast:** invalid fields show text and an icon, not only red. The existing orange button and its contrast are
   unchanged; check any new text colour against 4.5:1.
10. **Focus after a failed look-up:** Image type (decided), marked invalid with the reason as its description. Not announced twice.
11. **This document:** headings are in order, the diagram has a text version (above), and the wireframes are plain text. Plain
    text boxes are read as one block, so each screen's words are also in the lists and tables, not only in the drawings.

How it will be checked once built: axe on each screen and state; one keyboard-only pass (Tab, Shift+Tab, Enter, Space, no traps,
visible focus); VoiceOver for the announcements above; 200% zoom. Known not yet tested: screen reader on all of it.

## 1. Where people start

Header, signed out: About, Browse, Dashboard, Try, Log in. Signed in: About, Upload, Create, Browse, Dashboard.

**Answered:** your map has **Upload** (saves, then the editor) and **Create** (an empty editor) as two things.
In the text below, "Upload" is the page with the two choices and the form (today called Create, `/create`). Is that
right, and what does "Create" (empty editor) say on its button? It should just say "Create"

```mermaid
flowchart TD
  H[Home<br/>signed out only]
  L[Log in]
  T[Try it<br/>no account]
  B[Browse<br/>public STEM images]
  D[Dashboard<br/>My STEM images]
  C[Create]
  U[Upload]
  P[A STEM image page]
  E[Editor]

  H -->|Log in or sign up to create| L
  H -->|Try it, in the header| T
  H -->|Browse public STEM images| B
  L --> U
  H -. signed in .-> U 
  B -->|open one| P
  D -->|open one| E
  C -->|empty editor| E
  U -->|saved| E
  T -->|saved as a guest copy| E
```

**Text version of the diagram** (for anyone who cannot see it; it says the same):
- Home goes to Log in, Try it, or Browse. Signed-in people skip Home and land on Upload.
- Log in goes to Upload.
- Upload, once it has read the picture, saves and opens the Editor. Try it also ends in the Editor, as a guest copy.
- Create (an empty editor) opens the Editor.
- On Browse, opening a card goes to that STEM image's page. On the Dashboard, opening one goes to the Editor.

Decisions already made: signed-in people have no home page. Try it is for people
without an account; signed-in people are sent to Upload.

**Decided:** a signed-in person with no STEM images sees "You have no STEM images yet."

---

## 2. Home (signed out)  `components/Hero.tsx`, `components/HowItWorks.tsx`

```
# Make STEM images accessible.

Generate accessible representations of STEM images such as flowcharts, trees,
lists, and arrays. 

• Turn existing STEM images into structured data with associated, accessible representations
• Lets people explore STEM images through text, keyboard navigation, and touch
• Share one link that works across different access needs

[[Log in or sign up to create]]   [[Try it out]]   [[Browse public STEM images]]

Free to sign up. All LLM use is optional, and disclosed. 

Four pictures, captions:
  "STEM image in its original visual form" / "Structured, sectioned explanation" /
  "Navigate STEM images with a keyboard" / "Tactile rendering for swell paper"

## How It Works
Upload lets you upload a STEM image or slide deck, which is converted into descriptive text, and when possible, structured data (which you can edit). Create lets you create structured data from scratch. In either case, you are given a permalink to an image and other accessible representations. 

1. Step 1: Upload your original STEM image or slide deck. We extract the data and generate accessible formats. 
2. Step 2: Check the descriptive text and verify in the visual editor (if available for this data type)
3. Step 3: Publish a permalink. You can choose to make it available publicly, only to people with the link, or keep it private.   [[View example representations]]
```

Signed in, the first button reads `Upload a STEM image or slide deck.` and the fine print `Your STEM images and shared pages are listed on your dashboard.`

**[unsure]** The words say "flowcharts, trees, lists, and arrays" and "nodes, edges". They leave out circuits, charts
and slide decks, which Upload now handles. A suggested second sentence (edit freely):
`We support image descriptions, and add structure for flowcharts, trees, logic circuits and charts.`

---

## 3. Dashboard and Browse

### Dashboard  `pages/Dashboard.tsx`, `components/dashboard/*`
```
# My STEM images
(status, spoken: "Loading…" then "Loaded 12", plus " • Showing 3" when filtered)
(after signing in from Try it:) "Your Try it image is now in your account."

Page size [12 v]   (12, 24, 48)
Search [ Title, ID, or public slug ]     Status [All v]   (All, Published, Draft)

One card each:
  (thumbnail)  <title>
  v3   Created 12 Jan   Shared 14 Jan
  (sharing: Public / Anyone with the link / Only me; "Copy permalink"; "Open")
  [[Edit]]   [Delete]     Delete asks: "Delete this STEM image? <title> This cannot be undone."
```
**NEW**, when there are none: Just have:  `[[Upload a STEM image]]` (the button name is yours to set).

### Browse  `pages/PublicRepoPage.tsx`
```
# Public STEM images

Search [ Search title, description, or type… ]    Filter by image type [v]   (label heard only by screen readers)
(status, spoken: "Showing 4 of 12 STEM images")

One card each: (thumbnail) <title>   chip "Public"   (chip "Made without an account")
  summary, or "No description provided."     link, or "No public link available."

None shared:  "None available."   [[Try it]] or [[upload one]], or [[about]].
No match:     "No matches"
```

**[unsure]** Cards for charts and described images already work (step 3). No new words needed for them.

---

## 4. Create, screen by screen

### 4a. Start

```
[Upload a single image]   [Upload a whole slide deck]
```

- **Upload a single image** opens the file chooser straight away (PNG, JPEG or WebP), then once a file is selected goes to 4b.
- **Upload a whole slide deck** opens the file chooser straight away (PDF now; PowerPoint (.pptx) later), then once a file is selected goes to 6 (lecture upload). A slide deck can also be given as a link, so section 6 keeps its link field. **Decided.**

### 4b. A single image: ask for the basics

```
Required information to complete upload
Name                      [______________]
Image type                [Automatic v]       (Automatic, Flowchart, Tree, ..., Logic circuit, Chart)
Visibility            ( ) Public  (o) Anyone with the link  ( ) Only me
AI use   ( ) ok ( ) local models only*          <- nothing chosen to start; the person must choose (decided)
         text beside the choice: zero data retention, providers not FERPA approved, asked again for every image
Original image ( ) discard (o) keep privately ( ) show on shared page      <- "show on shared page" is off when Visibility is Only me
[Upload]
```
**Decided:** `[Upload]` is the one button. Pressing it looks at the picture, reads it and opens the editor: there is no second
"Read ..." press, because the AI choice was already made here. Without a choice for AI use, or without a name, pressing it
moves focus to the first missing field and says what is missing.

**Local models only:** never calls an AI model or Google Cloud Vision. Automatic is off (finding the type needs the AI model), so
the person picks the type, and whatever cannot be read locally is done by hand (the footnote says so; no per-type list).
- If the type is chosen by hand (not Automatic), the notice and the AI agreement are not shown here; each reader
  shows its own, as before.
- If the user switches to "select type manually" focus moves back to image type. 
- The hint under each type when the person picks it by hand:
- Footnote `*` (decided, no list of what is manual): `Local models run on our servers, do not use generative AI, and do not send your picture to any external service. Some tasks must then be done by hand.`

| Type | Hint |
|---|---|
| Flowchart | Steps and decisions connected by arrows. |
| Tree | One root; every other node has exactly one parent. |
| Binary tree | A tree where each node has at most two children (left, right). |
| Linked list | Nodes in a single chain, each pointing to the next. |
| Array | A row of values. Order is left to right. |
| 2D array | A grid of values in rows and columns. |
| Logic circuit | Logic gates and blocks (multiplexers, adders, flip-flops) joined by wires. Starts from a picture. |
| Chart | today: "Data in rows and columns, such as a time series or categories with values. Upload a CSV file, or a picture of a chart (PNG, JPEG or WebP) to read it into a table. When you are signed in you can save a shareable link from the chart tool."  **NEW:** "A chart or graph." |

Picked by hand as a text type, the buttons are `[Markdown editor]` and `[Visual editor]`; with no name: `Enter a name to enable these buttons.`; for a type that cannot be read from a picture: `<Type> images are written as text: use the Markdown editor.`

### 4c. Looking at the picture

```
Looking at adder.png…            (one status line, announced)
```

Nothing else to press. Leaves when it finds the type or fails.

### 4d. It found a type: go on as that type

| Found | What opens | What is sent so far | Next button |
|---|---|---|---|
| Flowchart, tree, binary tree, linked list | image reader, picture chosen | only the type look-up | none: reads at once |
| Logic circuit | circuit reader, picture chosen | only the type look-up | none: reads at once |
| Chart | chart reader, picture chosen, compact | only the type look-up | none: reads at once |
| Photograph, table, equation, illustration, other diagram | "Found: Described image" card, link to long description page |  only the type look-up | none yet (step 5c) |

A "Found: ..." line says what it is. If wrong, the person changes Image type (the picture stays). **Decided: there is no second press.** After the type is found the page goes straight on to reading (using the AI choice made in 4b), then the editor. With AI use = local models only, there is no look-up and no "Found" line.

Actual text today:
```
Found: Flowchart. <what the model said>. If that is wrong, change the image type above. Nothing else has been sent.
```
(labels: Flowchart, Tree, Binary tree, Linked list, Logic circuit, Chart, Described image)

**Reader panel (all types)**
```
Image: adder.png  (or "Reading did not finish", with the reason as an alert)
```

### 4e. It could not find the type

```
Image type                [Automatic v]       <- focus is here, marked invalid
  The AI analysis failed. Select an image type.
```

The picture is kept and all already entered metadata is kept. Picking a type from the menu goes straight on to reading with the picture and the choices already made (no press), as in 4d. **Decided.**
Reasons come from the server in its own words, for example "The AI provider rejected the API key." or "The AI model is not available right now."
Wrong kind of file: `<name> is not a PNG, JPEG or WebP picture. Choose one of those.`

### 4f. Extraction complete

Show the editor page for the relevant type

---

## 6. Slide decks (the other button)

Opens **Lecture decks**  `features/decks/pages/LectureDecksPage.tsx`. Takes a PDF or a link now; PowerPoint (.pptx) later (decided).
```
# Lecture decks
Looks at each slide and extracts the image types and content.

## Add slides
Where are the slides?  ( ) A PDF on this computer   ( ) A link (Google Slides, Google Drive, Dropbox, or a PDF)
PDF of the slides (up to 20 MB and 20 slides) [file]     or     Link to the slides [          ]
  "Anyone with the link must be able to view the slides. A linked deck can be checked for changes later."
Title (optional) [          ]
(no AI on the server:) "Finding and reading images and diagrams isn't set up on this server. You can still add slides, draw boxes and enter each diagram or image by hand."
[Add the slides]   ("Adding the slides…")    "Rendering the slides. A long deck can take a minute."
```
**[unsure]** It says "circuits" only. Step 7 widens it to every figure; a later wording: `Turn the figures in a lecture's slides into accessible STEM images.`
Planned later (step 7): per-box type control, decorative skipping, the same type finder per picture.

**[unsure]** Is the deck page the right place to land, or should it open straight to "Add slides"? Recommend: as is.

---


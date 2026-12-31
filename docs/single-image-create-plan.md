> **Status (2026-12-30).** Written while the Upload and Create flows were redesigned; most of it has shipped. Step 5a has shipped; 5b (charts as STEM images) and 5c (described images: the editor) have not. `/create` is no longer behind sign-in. Where this note and the code differ, the code is right.

# Step 5: the single-image Create flow

Read from the code at `main` after the refactor. Nothing here is built. Decisions already made by the owner:
the AI agreement is asked every time, the type is found and then corrected, nothing else is sent until
Read is pressed, the image is saved at once, and "keep the original" applies to every type.

## What Create does today (`src/pages/CreatePage.tsx`, 639 lines)

- The person picks the **type first** (a menu), then name, who can see it, then a type-specific path.
- **Flowchart, tree, binary tree, linked list:** `POST /jobs/process-upload`, poll `/jobs/:id`, then
  `POST /flowcharts`, then the editor. Notice-and-button consent. Keep-original and show-original boxes.
- **Circuit:** `CircuitUploadPanel` (same shape, `/jobs/process-circuit`), only when signed in and the
  server offers it.
- **Chart:** a separate branch. The file is only chosen here and carried to `/charts` in router state;
  the chart tool reads it, with its own choice of reader. Saved only when "Create permalink" is
  pressed, to the old `/charts` table, with the sharing hardcoded to "link".
- **Array, 2-D array, described:** no image upload (array types are text-only; there is no described path
  except the separate `/ld` page).
- Nothing finds the type for you.

## What exists on the backend already

- `POST /jobs/classify-image` (signed in, `allow_llm=true` every time, rate limited, picture dropped from
  the job afterwards) returns `{kind, stored_type, what}`.
- `POST /flowcharts` takes any `flowchart_type`, the picture (`image_data_url`), `image_public`, `sharing`,
  `short_alt`, `summary` and `json_data`. Chart and described rows are checked on save. A chart row can
  keep its picture with no schema change (`image_id` is on every row).
- Chart reading: `/jobs/extract-chart` (signed in; `allow_llm` chooses the AI model) and
  `/guest/extract-chart` (anyone; the built-in reader only).

## What does not exist yet, and so shapes the order

1. **A chart row cannot be edited.** Step 3 made a saved chart row *readable* (shared page, dashboard
   card). The editor page shows "This is a chart. It can't be changed in the diagram editor yet." The
   chart tool (`/charts`) still saves to the old table. So "save at once, then open in its editor" has no
   editor to open for a chart until the chart tool loads and saves through `/flowcharts`.
2. **No "describe" read.** For photographs, illustrations, equations, tables and other diagrams
   (everything stored as `described`) there is no job that writes the alt text and long description, and
   no editor for a described row (it is read-only today). Step 7 lists the prompt as still to write.
3. **Signed-out people** cannot use the AI model, so cannot be classified. They need a plain path.

So step 5 ships in four pieces, each usable on its own.

## 5a. The new front door, for the types that can already be read

The flow (one page, in this order, each part appearing when the one before is done):

1. **Choose a picture or PDF**, or "write it as text" (Markdown, visual editor; the existing buttons).
2. **Name it** (required), **who can see it** (`SharingControl`, default "anyone with the link"), **keep
   the original** (yes by default) and **show it on the shared page** (only when the page is shared).
3. **Agreement, every time.** One notice, built from one template, listing only what applies: the AI model
   (OpenRouter, zero data retention), plus Google Cloud Vision if it turns out to be a flowchart. Two
   buttons: "Find the type and read it" (agree) and "Don't send it; choose the type myself" (decline).
   Nothing is stored about the answer.
4. **Type found**, shown as "Read as: Circuit" with a "Change" control (a select with every type). One
   `classify-image` call. The `what` text ("a hand-drawn full adder") is shown beside it. Nothing else is
   sent. A wrong guess costs one call.
5. **Read** (a button). Runs the existing job for that type: `process-upload` for flowchart, tree, binary
   tree and linked list; `process-circuit` for circuits. The reading view (picture, seconds counter, what
   it will make) replaces `UploadJobStatus`, announced once.
6. **Saved at once** (`POST /flowcharts` with `sharing`, `image_public`, the type), then the editor opens.

Declining at step 3 skips steps 4 and 5's AI parts: the person chooses the type from the menu and gets only
what stays on our servers (the Markdown editor, the visual editor, and the built-in chart reader once 5b
lands). If a type needs the AI model and the person declined, say so and offer the text editors.

Chart and described pictures reach step 4 and are routed to what exists today (charts to the chart tool, as
now; described to a "write the description yourself" page, see 5c) until their own pieces land. So 5a does
not change those outcomes, it only finds the type for them.

**Files (frontend)**
- New `src/features/create/` holding the flow: `CreateFlow.tsx` (the page body), `AgreementNotice.tsx`
  (one template), `FoundType.tsx` ("Read as … Change"), `ReadingView.tsx` (the existing chart reading view
  generalised, absorbing `UploadJobStatus`), `useCreateImage.ts` (the state machine: picking, agreeing,
  finding, found, reading, saving, done, failed).
- `src/pages/CreatePage.tsx` becomes a thin page that renders the flow. The old circuit and flowchart
  panels (`CircuitUploadPanel`, the inline image section) are removed once their behaviour is inside the flow.
- `src/lib/api.ts` or a new `src/features/create/api.ts`: `classifyImage(file)`, calling
  `/jobs/classify-image` with `allow_llm=true` and polling `/jobs/:id`.
- `SharingControl` replaces the hand-written radio fieldset (keeps its help text and the public/image rules).
- `src/imageTypes/diagramTypes.ts`: a `readableByAi(type)` helper, so the menu can show which types need
  the model.

**Backend:** none for 5a.

**Tests**
- State machine: agree, find, change type, read, save, each failure, decline.
- Nothing is sent before agreement: a test that fails if any upload request is made first.
- The agreement is asked again for a second picture in the same session.
- `CreatePage.circuit.test.tsx` and `CreatePage.test.tsx` rewritten against the flow, keeping their
  assertions about circuits and about not offering the AI model signed out.
- Accessibility: axe on every state; headings; one live region; focus moves to the found type and then to
  the editor; keyboard-only run of the whole flow; 200% zoom; VoiceOver pass. Checked by hand before merge.

## 5b. Charts in the same flow (needs the chart tool to load and save through `/flowcharts`)

- The chart tool opens a chart row (`/charts?row=<id>` or inside the editor page), edits it, and saves with
  `PUT /flowcharts/:id`. New charts are created with `POST /flowcharts` at once after reading, with the
  chosen sharing and keep-original.
- Reading a chart picture uses the existing extract job. The agreement from step 3 covers it, so the
  chart tool's own second choice goes away.
- `/charts` (the old page) keeps working for old links until step 8.
- The editor page opens a chart row in the chart tool instead of the read-only message.

Backend: none expected (chart rows already store `{dataset, config, spec}` and the picture).
Tests: load, edit, save, keep-original, sharing, and that a chart can no longer be created in the old table.

## 5c. Described images

Two parts: the **describe job** (backend: a prompt and a handler that return the short alt text, 2-8
sentence long description and the key terms for a picture, with the length policy decided) and an **editor
for described rows** (frontend: the existing `AccessibilityEditorPanel` fields, plus the picture). The flow
then reads a described picture like any other type. Until it lands, "Read" on a described type saves the row
with empty text and opens the editor so the person writes it (no AI call).

## 5d. Decks reuse the same pieces

Not part of this step (step 7), but the agreement, found-type and reading components are built to be used
per box on the deck page.

## Risks

- The flow touches the page every new image goes through. Each piece lands behind the existing behaviour
  for the types it does not cover, and old tests stay green until their replacements exist.
- `classify-image` costs one model call per picture, and the rate limit (`CLASSIFY_PER_HOUR`, 60) applies.
  Show the limit message plainly.
- The agreement notice must be correct for what is actually sent. It is generated from the type once found,
  and a test pins the wording for each of the three cases (model only; model and Cloud Vision; nothing).
- A person who changes the type after it was found should not be asked to agree again unless the change adds
  a service (changing to a flowchart adds Cloud Vision).

## Decisions (owner)

1. **Choosing the type by hand joins the same path.** Anyone who cannot or will not use the type finder (the
   server has no AI model, or they decline the agreement) picks the type from the menu and then continues
   in the same flow: same name, sharing and keep-original fields, same Read step, same saving. Only the
   finding step is skipped. Check made in the code: `/create` is behind `RequireAuth`, so everyone on
   Create is signed in; signed-out people use the Try page and the guest editor, which this step does not
   change. So there is no separate signed-out path to build.
2. **Order:** 5a, then 5b, then 5c.
3. **Declining the agreement** leads to the text editors only (and to the built-in chart reader once 5b
   lands). No "just store it" option.

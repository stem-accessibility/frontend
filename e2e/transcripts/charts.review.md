# Review: what a screen reader says on /charts

A review of `charts.md` following `e2e/heard/review-prompt.md`, written by Claude in a Claude Code
session (subscription, no API call). Line numbers refer to `charts.md` as generated from `main`
(96f6bae). The transcript's wording is the tool's; items marked "check" depend on a real screen
reader's behaviour.

## High

1. **The sonification says each mapping twice, and says how to stop before every play.**
   Heard during Play, lines 1 and 3–6: "To stop playing the sonification, press the X key." then
   `Column "value" is mapped to pitch. Column "time" is mapped to time.`, then Erie's own
   "The time is mapped to time… The value is mapped to pitch…". Heard on every play, before the
   first note. Rules: `heard-twice` (2).
   *Change:* already made in PR #41 (the spec's description removed, Erie's stop line turned off).
   The same script run on #41's branch finds no `heard-twice`: the speech is the title, the
   mappings once, "Start playing.", the notes, "Finished."

2. **Eight Tab stops inside the chart picture, none of them useful.** Tab order 24–31: an
   "application" with no name, six groups with no name, and a group named
   "0 1 2 3 4 5 6 7 0 15 30 45 60" (the axis tick values, without meaning). The chart is
   announced as a graphic (reading 52) that says the table and navigable chart below give the same
   information, yet a keyboard or screen reader user has to Tab through these stops on every pass
   through the page. Rule: `unnamed-focus-stop` (7).
   *Change:* keep the chart out of the Tab order: in `src/components/charts/VisualChart.tsx`, turn
   off Recharts' keyboard layer (`accessibilityLayer={false}` on the LineChart, BarChart and
   ScatterChart; check the prop name in Recharts 3.4), or make the chart's contents unfocusable.
   After: Play sonification (Tab 23), then the data table (Tab 32). *Check* with NVDA that the
   graphic's label is still read once in browse mode.

## Medium

3. **"Navigable chart" is heard four times in five lines.** Reading 67, 68, 70, 71: region,
   heading, region again, tree. Every pass down the page. Rule: `same-name-nearby`.
   *Change:* `src/olli/OlliView.tsx:28` gives Olli's container its own `role="region"` and the same
   label as the section around it. Drop that role and label (the tree still gets its name, line 23).
   After: region "Navigable chart", heading "Navigable chart", the instructions, tree
   "Navigable chart": three, and the region/heading pair is the usual pattern (item 5). Going
   further, name the tree "Chart outline".

4. **Five lines before the first row of the data table.** Reading 53–57: region "Data table",
   heading "Data table", region "Data from line-example.csv", table "Data from line-example.csv
   (8 rows)", then the caption again. Rule: `same-name-nearby` (2).
   *Change:* the inner region (`src/components/charts/ChartDataTable.tsx:29`) is there so keyboard
   users can scroll a wide table; it needs a name, but it can share the table's caption with
   `aria-labelledby` (no new words), or the outer section can drop its region role and keep its
   heading. *Check* with NVDA and VoiceOver whether the caption is read again after the table's
   name (the transcript lists it as its own line; screen readers differ).

## Low, or not worth changing

5. **Region named like its heading** (Read a chart image 23–24, Chart specification 30–31,
   Chart options 39–40, Permalink 73–74): a region labelled by its heading is the usual pattern and
   makes it reachable by landmark navigation. Leave these, but consider whether every section needs
   to be a landmark: seven regions on one page make the landmark list long.

6. **The Chart options note is heard twice when reading down** (reading 41, then as the
   description of Chart title, 43; Tab 20). It describes the whole group, not the title field.
   *Change:* drop `aria-describedby` from Chart title, or move the note to the group
   (a `fieldset` with a `legend`). After: heard once when reading; Tab users hear the heading
   "Chart options" and the field names. Low: heard once per visit.

7. **Label read before its control** (5, `label-then-control`): normal in browse mode and expected
   by screen reader users. Leave.

8. **Long line** (reading 34, 41 words, the Vega-Lite note): could be two sentences shorter, but it
   is heard only by someone reading that section. Leave.

## First three changes

1. Merge #41 (speech says each mapping once; no spoken stop hint).
2. Take the Recharts chart out of the Tab order (item 2).
3. Remove the extra region in `OlliView.tsx` (item 3).

# Review: what a screen reader says on /charts

A review of `charts.md` following `e2e/heard/review-prompt.md`, written by Claude in a Claude Code
session (subscription, no API call). Line numbers refer to `charts.md` as generated from `main`
after #39, #40 and #41 merged. The transcript's wording is the tool's; items marked "check"
depend on a real screen reader's behaviour.

The sonification no longer says each mapping twice: since #41 the speech is the title, "This
stream has the following sound mappings.", each mapping once, "Start playing.", the notes, and
"Finished." (Heard during Play). The rule `heard-twice` finds nothing.

## High

1. **Eight Tab stops inside the chart picture, none of them useful.** Tab order 26–33: an
   "application" with no name, six groups with no name, and a group named
   "0 1 2 3 4 5 6 7 0 15 30 45 60" (the axis tick values, without meaning). The chart is
   announced as a graphic (reading 58) that says the table and navigable chart below give the same
   information, yet a keyboard or screen reader user has to Tab through these stops on every pass
   through the page. Rule: `unnamed-focus-stop` (7).
   *Change:* keep the chart out of the Tab order: in `src/components/charts/VisualChart.tsx`, turn
   off Recharts' keyboard layer (`accessibilityLayer={false}` on the LineChart, BarChart and
   ScatterChart; check the prop name in the installed Recharts), or make the chart's contents
   unfocusable. After: Stop sonification (Tab 25), then the data table (Tab 34). *Check* with NVDA
   that the graphic's label is still read once in browse mode.

## Medium

2. **"Navigable chart" is heard four times in five lines.** Reading 73, 74, 76, 77: region,
   heading, region again, tree. Every pass down the page. Rule: `same-name-nearby`.
   *Change:* `src/olli/OlliView.tsx` gives Olli's container its own `role="region"` with the same
   label as the section around it. Drop that role and label (the tree still gets its name).
   After: region, heading, the instructions, tree: three, and the region/heading pair is the usual
   pattern (item 6). Going further, name the tree "Chart outline".

3. **Five lines before the first row of the data table.** Reading 59–63: region "Data table",
   heading "Data table", region "Data from line-example.csv", table "Data from line-example.csv
   (8 rows)", then the caption again. Rule: `same-name-nearby` (2).
   *Change:* the inner region (`src/components/charts/ChartDataTable.tsx`) is there so keyboard
   users can scroll a wide table (it is also Tab stop 34); it needs a name, but it can share the
   table's caption with `aria-labelledby` (no new words), or the outer section can drop its region
   role and keep its heading. *Check* with NVDA and VoiceOver whether the caption is read again
   after the table's name (the transcript lists it as its own line; screen readers differ).

4. **The Play button's stop instructions are heard twice when reading down.** Reading 54 (the
   button's description) and 56 (the same sentences as text after the Stop button): "Audio is
   generated in your browser using Erie. To stop it, use the Stop button, press Escape, or move to
   another control." Rule: `description-also-text`. Tab users hear it once (Tab 24), which is what
   the description is for.
   *Change:* hide the visible copy from the accessibility tree (`aria-hidden="true"` on the note),
   or keep the visible note and drop "Audio is generated in your browser using Erie." from the
   description so only the stop instructions are repeated. After: heard once when reading.

## Low, or not worth changing

5. **"What you will hear" is 67 words** (reading 53). It is the summary someone reads to decide
   whether to play, and every sentence carries information (length, note count, range, trend).
   Could drop "A voice first reads the title and explains how the sound works." since the speech
   itself says so. Low.

6. **Region named like its heading** (Read a chart image 25–26, Chart specification 32–33,
   Chart options 41–42, Sonification 50–51, Permalink 79–80): a region labelled by its heading is
   the usual pattern and makes it reachable by landmark navigation. Leave these, but consider
   whether every section needs to be a landmark: eight regions on one page make the landmark list
   long.

7. **The Chart options note is heard twice when reading down** (reading 43, then as the
   description of Chart title, 45; Tab 21). It describes the whole group, not the title field.
   *Change:* drop `aria-describedby` from Chart title, or move the note to the group
   (a `fieldset` with a `legend`). Low: heard once per visit.

8. **Label read before its control** (5, `label-then-control`): normal in browse mode and expected
   by screen reader users. Leave.

9. **Long line** (reading 36, 41 words, the Vega-Lite note): heard only by someone reading that
   section. Leave.

10. **Erie's mapping sentences end mid-phrase** ("The minimum value 10 is mapped to", ", and the
    maximum value 50 is mapped to"): Erie plays a tone where the sentence breaks, which the
    transcript does not show. *Check* by ear that the tones fall there; not a markup change.

Not a page problem: the "Erie" link inside the h1 is Tab stop 8 but not its own line in the
reading order, because the tool reads the heading's name only. A screen reader in browse mode
announces the link inside the heading.

## First three changes

1. Take the Recharts chart out of the Tab order (item 1).
2. Remove the extra region in `OlliView.tsx` (item 2).
3. Say the Play button's stop instructions once (item 4).

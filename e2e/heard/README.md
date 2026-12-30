# What a screen reader would say (`e2e/heard`)

Writes a transcript of what a screen reader would announce on a page, so repetition and verbosity
can be found and fixed, and asks Claude how to improve it without paying for API calls.

- `run.mjs` opens each page listed in it in Chrome, puts it in a state worth reading, and records:
  the page in reading order (browse mode), the Tab order, and what is heard while scripted
  actions play out (live-region announcements and the page's own Web Speech, such as Erie's).
- `heard.mjs` turns Chromium's accessibility tree into lines (role, name, states, description) and
  finds repetition by rule: a name heard again within a few lines, a label read before its control,
  a description also on the page as text, Tab stops with no name or the same name, a phrase
  heard twice during an action, and very long lines. Tested by `heard.test.mjs` (`npm test`).
- The transcripts go to `e2e/transcripts/<page>.md`. Committed, they work as a baseline: a pull
  request that changes what is heard shows it in the diff.

The wording is the tool's, not NVDA's, JAWS's or VoiceOver's. The names, roles, states and
descriptions are what Chrome hands to screen readers, so repetition in them is real; real screen
readers add their own words and differ from each other. Check a finding with a real screen reader
before a large change.

## Make the transcripts

Start the dev server (`npm run dev`; these pages need no backend), then:

```bash
npm run test:heard
```

Or `node e2e/heard/run.mjs charts` for one page. Env: `FRONTEND_URL` (default
`http://localhost:5173`), `CHROME_PATH` (default macOS Chrome), `HEARD_OUT` (default
`e2e/transcripts`). No API calls, no network beyond the dev server.

To add a page, add an entry to `PAGES` in `run.mjs`: its path, a `setup` that puts it in the
state to read, and `actions` whose announcements to record.

## Ask Claude how to improve it (on your subscription)

No API key is used. Any of these runs on a Claude subscription:

- In a Claude Code session: "Review e2e/transcripts/charts.md with e2e/heard/review-prompt.md".
- From a terminal, with the `claude` CLI signed in to your subscription (not an API key):

  ```bash
  claude -p "$(cat e2e/heard/review-prompt.md)" < e2e/transcripts/charts.md > e2e/transcripts/charts.review.md
  ```

- On a schedule: a Claude Code scheduled task (cloud) or a launchd job on an always-on Mac can run
  `npm run test:heard` and the command above, then open an issue or a pull request with the review.
  Not set up yet.

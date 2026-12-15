You are reviewing a transcript of what a screen reader would say on one page of a web app for
STEM accessibility (charts, sonification, long descriptions, braille). The transcript was made
from Chromium's accessibility tree by e2e/heard/run.mjs; its wording is the tool's, not NVDA's,
JAWS's or VoiceOver's. It has four parts: the page in reading order (browse mode), the Tab order,
what is heard while scripted actions play out (live-region announcements, and the page's own Web
Speech, which the browser speaks over the screen reader), and candidate findings from simple rules.

Find where a blind screen reader user hears the same thing more than once, hears more than they
need before what matters, or hears something unclear (no name, numbers with no meaning, a role
that does not fit). For each problem:

1. Quote the lines (by part and number) and say what a listener actually hears, in order.
2. Say why it matters: how often it is heard (every visit, every Tab, every play), and how much
   it costs. Common screen reader behaviour that users expect (a label read before its field in
   browse mode, a heading after its landmark) is low priority unless it adds up.
3. Propose the smallest change in the page (markup, ARIA, text) and what the listener would hear
   after it. Do not remove information someone needs; prefer shortening and de-duplicating.
4. Rate it: high (heard often, or blocks understanding), medium, or low.

Also say which rule findings you think are not worth changing, and why. Do not invent problems
the transcript does not show; if a judgement depends on a real screen reader's behaviour, say so
and say what to check with NVDA or VoiceOver. End with the three changes you would make first.
Write plainly and briefly, as a list.

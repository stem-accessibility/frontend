> **Status (2026-12-30).** Written while the Upload and Create flows were redesigned; most of it has shipped. This is the reasoning behind the logged-out flow (guest image limit, what needs an account). Where this note and the code differ, the code is right.

# The experience without an account

How to use: edit the words, or write `?? note` after a line. **Today** = what the site does now. **PROPOSED** = my
suggestion. **[unsure]** = my guess. Nothing is built yet.

## What a person without an account can do today

- Header: About, Browse, **Try it**, Log in. Home has **Log in or sign up to create**, **Try it out** (goes to Try it), **Browse public STEM images**.
- **Try it** (`/try`) is the editor with a banner: "Try it, no account needed. Your STEM image is kept with this browser (a cookie holds a
  random token, nothing else), and you can make one. Anyone with its link can see it, but it is not listed in Browse. Create an account to
  keep it, ... who can see them. No AI is used here."
- **One** STEM image per browser, saved by link only, never listed in Browse, **no original picture kept**, **no AI**.
- Types a guest can save: the ordinary ones (flowchart, tree, binary tree, linked list, array, 2D array). **Not** circuits, charts,
  described images or slide decks (they need an account).
- Signing in later **claims** the guest image into the account.
- **Not offered to guests today:** uploading a picture at all. (A guest chart reader exists on the server, the built-in one only, but no
  page uses it now that charts start from Upload.)
- Browse and shared pages (`/p/:slug`) work for everyone.

## The problem with the new flow

Header and Home now point signed-in people to **Upload** and **Create**, but a signed-out person is sent to Log in or to a
separate **Try it** page that looks and works differently. Upload's AI-use question ("OK to use AI models" or "Local models only") has a
clear answer for a guest, because the server never lets guests use AI. And "Local models only" already means: charts use the built-in
reader; everything else is by hand.

## PROPOSED: one set of pages, with a smaller offer for guests

Same **Upload** and **Create** for everyone. The header for a signed-out person: About, Browse, Upload, Create, Log in. "Try it" goes
away as a separate page and a separate word.

```
Upload (signed out)
# Upload a STEM image or slide deck
[Upload a single image]   [Upload a whole slide deck]      <- the deck button says it needs an account (see below)
...form as for signed-in people, with these differences:
Visibility          fixed: "Anyone with the link"   (Public and Only me are not offered; text: "Without an account, your STEM image is shared by link only.")
AI use              fixed: "Local models only*"     (no choice; the footnote text shown)
Original image      fixed: "Discard it after reading"   (a guest copy keeps no picture)
[Upload]
```

What each press does for a guest, by type:

| Type | A guest gets |
|---|---|
| Chart | Built-in reader (`/guest/extract-chart`), then Visualizations. No permalink (needs an account). |
| Flowchart, tree, binary tree, linked list | Empty editor of that type, to fill in by hand. |
| Logic circuit | Not available: "Circuits need an account." |
| Slide deck | Not available: "Slide decks need an account." |
| Automatic | Not available: "Finding the type needs an AI model, so choose the type yourself." (as for local models only) |

Create (signed out): the same page as for signed-in people, with Visibility fixed to "Anyone with the link".

**The one-image limit:** a guest may have one STEM image. When they press Upload or Create and already have one, say so first:
`You already have a STEM image in this browser. Create an account to keep it and make more.` with **Log in** and **Open it**
(`Open it` goes to the existing image). No second guest image is created.

**After saving a guest image:** the editor shows the existing banner, shortened:
`Your STEM image is kept in this browser and shared by link. [[Create an account]] to keep it and choose who can see it.`

## Home, signed out

```
[[Log in or sign up]]   [[Upload]]   [[Browse public STEM images]]
Free to sign up. All LLM use is optional, and disclosed.
```
**PROPOSED:** replace `Try it out` with `Upload`, so the first action works without signing up. Keep the fine print.

## Questions only you can answer

1. **Does "Try it" disappear as a name and a page?** I recommend yes: Upload and Create are the entry points for everyone, and a guest just
   gets the smaller offer above. `/try` would redirect to Create. yes!
2. **Can a guest upload a picture at all?** Only charts have a local reader. Is it fine that a guest who uploads a flowchart picture
   gets an empty editor and loses the picture? Alternative: don't let guests upload pictures, only Create and charts. Yes they can upload.
3. **Should a guest chart get a link?** Charts shared by link need an account today. Recommend: no, with "Create an account to save a link." sure.
4. **One image only?** Keep it, and add the message above? Or raise it? keep it and add the message above.
5. **Sign-in prompts:** should "Log in" appear on the form itself, as in `Log in to choose who can see it and keep your picture`, or only
   in the header and the banner? Lte's show all the same features as a logged in person, but any feature that's not enabled takes them to the login page?
6. **Slide decks** stay account-only. Say so on the button (`Upload a whole slide deck` plus the description "Needs an account") or
   after pressing it? Same deal-- if they click upload slid edeck, show an alert and switch to create an account.

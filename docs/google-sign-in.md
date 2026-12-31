# Google sign-in

The login page has **Continue with Google**. Anyone with a Google account can use it, including `@uw.edu`
accounts (UW's own sign-in page appears first). It both logs in and signs up. No backend change is involved:
the backend only checks the token Supabase issues.

## Google consent screen values

- App name `STEM-Accessibility`; home page and links on `https://stem-access.org`:
  privacy policy `https://stem-access.org/privacy`, terms `https://stem-access.org/terms`.
- Authorized domains: `stem-access.org` and the Supabase host (`<ref>.supabase.co`).
- Scopes: `openid`, `email`, `profile` only.

## Setup (once per Supabase project: staging and production)

1. **Google Cloud Console** → APIs & Services → Credentials → *Create OAuth client ID*, type **Web application**.
   - Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`.
   - OAuth consent screen: type **External**, add the app name, a support email, and links to the home page and
     privacy policy. While it is in *Testing*, only listed test users can sign in; **publish** it for real students.
2. **Supabase** → Authentication → Providers → **Google**: turn it on and paste the client ID and secret.
3. **Supabase** → Authentication → URL Configuration: set **Site URL** to `https://stem-access.org` and add to *Redirect URLs*
   `https://stem-access.org/**`, `http://localhost:5173/**`, and any Vercel preview address you want to test on.
   Without this, Supabase sends people to the Site URL (a stray `localhost` there lands people on a dead page).

## How it behaves

- After Google, the person returns to the plain `/login`, which sees the session and moves on to the page they wanted
  (kept in the tab's session storage, and only a path on this site; see `src/lib/safeNext.ts`).
- A guest's try-it figure is added to the account, as with any other sign-in.
- An existing password account with the same verified email is linked to the Google sign-in by Supabase, so its
  decks and notes stay.
- Signing up with Google does not create a `profiles` row (the password sign-up form does); nothing else reads it.

## Check before telling students

Sign in with a real `@uw.edu` account on staging. If UW IT blocks the app ("app blocked" from Google), UW IT has to
allow it for `@uw.edu` accounts; basic sign-in (name and email) is normally allowed.

## Getting the consent screen verified

Google reviews the privacy policy before an app can be opened to everyone. It checks that the policy:
- is on a domain you have **verified** in Google Search Console (add `stem-access.org` there), and is not the home page;
- is readable without scripts (the build writes `/privacy` and `/terms` as plain HTML for this);
- names the app and organization, says what Google data is accessed, how it is used, who gets it, how it is protected,
  and how long it is kept and how it is deleted, and carries the Limited Use sentence;
- is linked from the home page (the footer is on every page) and from the sign-in screen.

Keep `src/pages/LegalPages.tsx` true to what the site does; if sign-in starts using more Google data, update it first.

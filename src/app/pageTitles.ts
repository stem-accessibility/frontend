import { matchPath } from "react-router-dom";

export const SITE_NAME = "STEM-Accessibility";
export const HOME_TITLE = "STEM-Accessibility: make STEM images accessible";

export function formatPageTitle(page: string): string {
  return `${page} | ${SITE_NAME}`;
}

const ROUTE_TITLES: ReadonlyArray<readonly [pattern: string, title: string]> = [
  ["/about", "About"],
  ["/charts", "Charts"],
  ["/charts/:slug", "Shared chart"],
  ["/guidance", "Alt text guidance"],
  ["/resources", "Accessibility resources"],
  ["/login", "Log in or sign up"],
  ["/auth/callback", "Signing in"],
  ["/browse", "Browse public STEM images"],
  ["/try", "Try it"],
  ["/editor", "STEM image editor"],
  ["/examples", "Browse public STEM images"],
  ["/grafari", "Grafari playground"],
  ["/viz/:id", "Visualization results"],
  ["/ld", "Long description builder"],
  ["/ld/:slug", "Long description"],
  ["/p/:public_slug", "Shared STEM image"],
  ["/p/:public_slug/json", "STEM image data (JSON)"],
  ["/d/:slug", "Shared lecture deck"],
  ["/decks/new", "Upload a slide deck"],
  ["/decks/:deckId", "Slide deck results"],
  ["/lecture-decks", "Lecture decks"],
  ["/lecture-decks/new", "Lecture decks"],
  ["/lecture-decks/:deckId", "Lecture deck"],
  ["/dashboard", "My STEM images"],
  ["/account", "Account"],
  ["/upload", "Create a STEM image"],
  ["/create/markdown", "Create a STEM image"],
  ["/create", "Create a STEM image"],
  ["/editor/:id", "STEM image editor"],
  ["/flowchart/:id", "STEM image"],
  ["/flowchart/:id/json", "STEM image data (JSON)"],
];

export const NOT_FOUND_TITLE = formatPageTitle("Page not found");

export function pageTitleFor(pathname: string): string {
  if (matchPath({ path: "/", end: true }, pathname)) return HOME_TITLE;

  for (const [pattern, title] of ROUTE_TITLES) {
    if (matchPath({ path: pattern, end: true }, pathname)) return formatPageTitle(title);
  }

  return NOT_FOUND_TITLE;
}

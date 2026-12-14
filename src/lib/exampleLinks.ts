/**
 * The page the home page links to as its worked example ("See what you get",
 * "One STEM image. Multiple accessible representations", "View example representations").
 *
 * Which STEM image to show depends on the deployment: a slug only exists in one database, so a
 * fixed slug would break in local development, on a campus that runs its own copy, or if the
 * image were unpublished. Set VITE_EXAMPLE_SLUG to the slug of a STEM image published with
 * "Public" sharing (for stem-access.org: 25db9b236623, "Class assignment"). Without it the links
 * go to Browse, which always exists.
 *
 * The links used to point to the old AccessFlow permalink (www.access-flows.com/p/66c886fb4eb5),
 * which only shows "Error: Failed to fetch" since the AccessFlow backend was suspended.
 */
export function exampleRepresentationsPath(slug: string | undefined): string {
  const trimmed = slug?.trim();
  return trimmed ? `/p/${encodeURIComponent(trimmed)}` : "/browse";
}

export const EXAMPLE_REPRESENTATIONS_PATH = exampleRepresentationsPath(
  import.meta.env.VITE_EXAMPLE_SLUG
);

// Where to go after signing in, taken from `?next=`. Only a path on this site is allowed: anything else (another
// site, `//host`, `/\host`, or a path with a tab or newline that a browser strips back into `//host`) goes to the
// dashboard, so a link cannot send someone to another site right after they sign in.
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    const base = "https://example.invalid";
    return new URL(next, base).origin === base ? next : fallback;
  } catch {
    return fallback;
  }
}

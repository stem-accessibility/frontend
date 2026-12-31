// A signed-in student's reading and download settings. The server keeps one set per account and checks it
// (backend/src/preferences.py); these are the same names and defaults, and the one-click presets.
import { apiFetch } from "../../lib/api";

export type ViewPreference = "" | "visual" | "navigable" | "table" | "tactile" | "braille" | "sound";
export type BundleFormat = "md" | "doc" | "tex";
export type FigureFormat = "html" | "md" | "txt" | "brf";

export type Preferences = {
  layout: {
    /** The figure as it was drawn, open at the top of the page. */
    original_first: boolean;
    /** The alt text as visible text. It is always still the picture's alt, for screen readers. */
    show_alt_text: boolean;
    long_description: "expanded" | "collapsed";
  };
  audio: {
    /** A large Read aloud button at the top of the page. */
    prominent_button: boolean;
    rate: number;
  };
  default_view: ViewPreference;
  downloads: {
    bundle_format: BundleFormat;
    figure_format: FigureFormat;
    include_sources: boolean;
    include_notes: boolean;
  };
};

export const DEFAULT_PREFERENCES: Preferences = {
  layout: { original_first: false, show_alt_text: true, long_description: "expanded" },
  audio: { prominent_button: false, rate: 1 },
  default_view: "",
  downloads: { bundle_format: "md", figure_format: "txt", include_sources: true, include_notes: true },
};

/** A starting point a student can pick and then adjust. */
export const PRESETS: { id: string; label: string; hint: string; prefs: Preferences }[] = [
  {
    id: "default",
    label: "Standard",
    hint: "The page as it comes: alt text, then the long description, with the original image folded away.",
    prefs: DEFAULT_PREFERENCES,
  },
  {
    id: "focus",
    label: "Focus",
    hint: "The original figure first, a large Read aloud button, no alt text on the page and the long description folded.",
    prefs: {
      layout: { original_first: true, show_alt_text: false, long_description: "collapsed" },
      audio: { prominent_button: true, rate: 1 },
      default_view: "",
      downloads: DEFAULT_PREFERENCES.downloads,
    },
  },
  {
    id: "listen",
    label: "Listen first",
    hint: "A large Read aloud button at the top; everything else as usual.",
    prefs: {
      ...DEFAULT_PREFERENCES,
      audio: { prominent_button: true, rate: 1 },
    },
  },
];

/** The saved settings with the defaults under anything missing, whatever the server sent. */
export function withDefaults(raw: unknown): Preferences {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Preferences>;
  return {
    layout: { ...DEFAULT_PREFERENCES.layout, ...(r.layout ?? {}) },
    audio: { ...DEFAULT_PREFERENCES.audio, ...(r.audio ?? {}) },
    default_view: (r.default_view ?? DEFAULT_PREFERENCES.default_view) as ViewPreference,
    downloads: { ...DEFAULT_PREFERENCES.downloads, ...(r.downloads ?? {}) },
  };
}

export async function fetchPreferences(): Promise<Preferences> {
  const res = await apiFetch<{ preferences: unknown }>("/me/preferences");
  return withDefaults(res.preferences);
}

export async function savePreferences(prefs: Preferences): Promise<Preferences> {
  const res = await apiFetch<{ preferences: unknown }>("/me/preferences", {
    method: "PUT",
    json: { preferences: prefs },
  });
  return withDefaults(res.preferences);
}

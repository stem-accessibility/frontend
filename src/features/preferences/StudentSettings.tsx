// "How I read figures": the settings a signed-in student keeps on their account. Presets only fill in the form;
// nothing is saved until Save settings is pressed.
import { useEffect, useId, useState, type ReactNode } from "react";
import { usePreferences } from "./PreferencesProvider";
import {
  PRESETS,
  type BundleFormat,
  type FigureFormat,
  type Preferences,
  type ViewPreference,
} from "./preferences";

const VIEW_OPTIONS: { value: ViewPreference; label: string }[] = [
  { value: "", label: "The usual first view for each kind of figure" },
  { value: "navigable", label: "Navigable (move through the parts)" },
  { value: "table", label: "Table" },
  { value: "visual", label: "Visual" },
  { value: "sound", label: "Sound (charts)" },
  { value: "tactile", label: "Tactile graphic" },
  { value: "braille", label: "Braille" },
];
const BUNDLE_OPTIONS: { value: BundleFormat; label: string }[] = [
  { value: "md", label: "Markdown (.md)" },
  { value: "doc", label: "Word (.doc)" },
  { value: "tex", label: "LaTeX (.tex)" },
];
const FIGURE_OPTIONS: { value: FigureFormat; label: string }[] = [
  { value: "html", label: "HTML" },
  { value: "md", label: "Markdown" },
  { value: "txt", label: "Plain text" },
  { value: "brf", label: "Braille (.brf)" },
];
const RATES = [0.75, 1, 1.25, 1.5, 2];

function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="settings-field">
      <label htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
      </label>
      {hint && (
        <p className="settings-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: ReactNode;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="settings-field">
      <label htmlFor={id}>{label}</label>{" "}
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function StudentSettings() {
  const { prefs, loaded, save } = usePreferences();
  const [draft, setDraft] = useState<Preferences>(prefs);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const rateId = useId();

  useEffect(() => setDraft(prefs), [prefs]);

  const set = <G extends keyof Preferences>(group: G, patch: Partial<Preferences[G]> | Preferences[G]) =>
    setDraft((d) => ({ ...d, [group]: typeof patch === "object" && patch !== null ? { ...(d[group] as object), ...patch } : patch }));

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await save(draft);
      setStatus("Saved. These settings now apply on every device you sign in on.");
    } catch (err: any) {
      setError(err?.message || "Could not save your settings. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings" aria-labelledby="settings-h">
      <h2 id="settings-h">How I read figures</h2>
      <p className="settings-hint">
        These are kept with your account. They change how a shared figure is laid out for you and what your
        downloads contain. Nothing else changes: the figure's alt text, long description and every accessible
        version are still there.
      </p>
      {!loaded ? (
        <p role="status">Loading your settings…</p>
      ) : (
        <form onSubmit={onSave}>
          <fieldset>
            <legend>Start from</legend>
            <ul className="settings-presets">
              {PRESETS.map((p) => (
                <li key={p.id}>
                  <button type="button" className="btn btn--outline" onClick={() => { setDraft(p.prefs); setStatus(`${p.label} filled in. Press Save settings to keep it.`); }}>
                    {p.label}
                  </button>{" "}
                  <span className="settings-hint">{p.hint}</span>
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset>
            <legend>On the figure's page</legend>
            <Check
              label="Show the original figure first"
              hint="The figure as it was drawn, open at the top, instead of folded away at the bottom."
              checked={draft.layout.original_first}
              onChange={(v) => set("layout", { original_first: v })}
            />
            <Check
              label="Show the alt text on the page"
              hint="Turn off to leave it out of the page. Screen readers still get it as the picture's alt text."
              checked={draft.layout.show_alt_text}
              onChange={(v) => set("layout", { show_alt_text: v })}
            />
            <Pick
              label="Long description"
              value={draft.layout.long_description}
              options={[
                { value: "expanded", label: "Open" },
                { value: "collapsed", label: "Folded, to open when I want it" },
              ]}
              onChange={(v) => set("layout", { long_description: v })}
            />
            <Pick
              label="Open each figure on"
              value={draft.default_view}
              options={VIEW_OPTIONS}
              onChange={(v) => set("default_view", v)}
            />
          </fieldset>

          <fieldset>
            <legend>Audio</legend>
            <Check
              label="Put a large Read aloud button at the top"
              hint="It reads the alt text and the long description. Nothing plays until you press it."
              checked={draft.audio.prominent_button}
              onChange={(v) => set("audio", { prominent_button: v })}
            />
            <div className="settings-field">
              <label htmlFor={rateId}>Reading speed</label>{" "}
              <select id={rateId} value={String(draft.audio.rate)} onChange={(e) => set("audio", { rate: Number(e.target.value) })}>
                {RATES.map((r) => (
                  <option key={r} value={String(r)}>
                    {r === 1 ? "1× (normal)" : `${r}×`}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>

          <fieldset>
            <legend>Downloads</legend>
            <Pick label="Lecture study bundle" value={draft.downloads.bundle_format} options={BUNDLE_OPTIONS} onChange={(v) => set("downloads", { bundle_format: v })} />
            <Pick label="A figure's description" value={draft.downloads.figure_format} options={FIGURE_OPTIONS} onChange={(v) => set("downloads", { figure_format: v })} />
            <Check
              label="Include the figures' source files"
              hint="Mermaid, CircuiTikZ, data tables and JSON, in a sources folder in the bundle."
              checked={draft.downloads.include_sources}
              onChange={(v) => set("downloads", { include_sources: v })}
            />
            <Check
              label="Include my notes"
              hint="In Markdown, Word and LaTeX downloads. You can still change this on each download."
              checked={draft.downloads.include_notes}
              onChange={(v) => set("downloads", { include_notes: v })}
            />
          </fieldset>

          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Saving…" : "Save settings"}
          </button>
          <p role="status" className="settings-hint">
            {status}
          </p>
          {error && <p role="alert" className="settings-error">{error}</p>}
        </form>
      )}
    </section>
  );
}

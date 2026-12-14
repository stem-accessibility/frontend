import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import { circuitOf, textWrittenByOwner } from "../../lib/circuitData";
import { logResearchEvent } from "../../lib/logResearchEvent";
import { normalizeSharing, type Sharing } from "../../lib/sharing";
import {
  LONG_DESCRIPTION_SECTION_META,
  buildLongDescriptionMarkdown,
  parseLongDescriptionMarkdown,
} from "../../services/longDescription";
import {
  circuitProblems,
  circuitSavePayload,
  editCircuitInWords,
  previewCircuit,
} from "../../services/circuits";
import type { Netlist } from "../../types/circuit";
import type { LongDescriptionSectionKey, LongDescriptionSections } from "../../types/longDescription";
import type { FlowchartData } from "../../types/types";
import SharingControl from "../SharingControl";
import RepresentationBrowser from "../access-reps/RepresentationBrowser";
import { CircuitPicture } from "../access-reps/circuit/CircuitLatex";
import "../../pages/styles/DiagramEditorPage.css";
import "./circuitEditor.css";

/** A saved circuit as GET /get/<id> returns it. */
export type CircuitRecord = {
  flowchart_id: string;
  json_data: FlowchartData;
  summary: string;
  short_alt?: string | null;
  title?: string | null;
  has_image: boolean;
  sharing?: string | null;
  image_public?: boolean;
  is_published?: boolean;
  public_slug?: string | null;
};

const SECTION_KEYS = Object.keys(LONG_DESCRIPTION_SECTION_META) as LongDescriptionSectionKey[];
const pretty = (n: Netlist) => JSON.stringify(n, null, 2);

type GeneratedText = { shortAlt: string; sections: LongDescriptionSections };

/**
 * The editor for a saved circuit. A circuit is checked against the picture it was read from and
 * corrected in words or as a netlist; the server rebuilds every view from the netlist on each
 * preview and save. The flowchart canvas and Markdown editor don't apply to circuits.
 */
export default function CircuitEditor({ record }: { record: CircuitRecord }) {
  const id = useId();
  const location = useLocation();
  const readerWarnings = ((location.state as { circuitWarnings?: unknown } | null)?.circuitWarnings ??
    []) as string[];
  const flowchartId = record.flowchart_id;

  const [data, setData] = useState<FlowchartData>(record.json_data);
  const circuit = useMemo(() => circuitOf(data), [data]);
  const [title, setTitle] = useState(record.title ?? "");
  const [shortAlt, setShortAlt] = useState(record.short_alt ?? "");
  const [sections, setSections] = useState<LongDescriptionSections>(() =>
    parseLongDescriptionMarkdown(record.summary ?? "")
  );
  const summary = useMemo(() => buildLongDescriptionMarkdown(sections), [sections]);
  // Once the person has written their own text, a changed circuit's new description waits for
  // them to choose it instead of replacing what they wrote. Text saved on an earlier visit counts:
  // it starts as theirs when it differs from the description the circuit came with.
  const [textEdited, setTextEdited] = useState(() => {
    const c = circuitOf(record.json_data);
    return !!c && textWrittenByOwner(record.short_alt ?? "", parseLongDescriptionMarkdown(record.summary ?? ""), c.description);
  });
  // After a hand edit of the netlist, the alt text and description still describe the old circuit.
  const [descriptionStale, setDescriptionStale] = useState(false);
  const [newText, setNewText] = useState<GeneratedText | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!record.has_image) return;
    let cancelled = false;
    apiFetch<{ image_data_url: string }>(`/get/${encodeURIComponent(flowchartId)}/image`)
      .then((img) => !cancelled && setImageUrl(img?.image_data_url ?? null))
      .catch(() => !cancelled && setImageUrl(null));
    return () => {
      cancelled = true;
    };
  }, [flowchartId, record.has_image]);

  const [netlistText, setNetlistText] = useState(() => (circuit ? pretty(circuit.netlist) : ""));
  const [netlistChanged, setNetlistChanged] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);
  const [checkStatus, setCheckStatus] = useState("");

  const [instruction, setInstruction] = useState("");
  const [changing, setChanging] = useState(false);
  const [changeStatus, setChangeStatus] = useState("");
  const [changeError, setChangeError] = useState<string[]>([]);
  const [changeWarnings, setChangeWarnings] = useState<string[]>([]);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  // Save, change in words and check each replace the circuit, so only one runs at a time.
  const busyRef = useRef(false);
  const busy = saving || changing || checking;
  const [saveStatus, setSaveStatus] = useState("");
  const [saveErrors, setSaveErrors] = useState<string[]>([]);

  const [sharing, setSharing] = useState<Sharing>(normalizeSharing(record.sharing));
  const [imagePublic, setImagePublic] = useState(!!record.image_public);
  const [publicSlug, setPublicSlug] = useState(record.public_slug ?? null);
  const [isPublished, setIsPublished] = useState(!!record.is_published);

  // Unsaved work is lost on leaving; ask the browser to warn first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!circuit) {
    return (
      <section className="diagram-main" aria-labelledby={`${id}-h`}>
        <h1 id={`${id}-h`}>Circuit editor</h1>
        <p role="alert">
          This STEM image is saved as a circuit but its circuit is missing, so it can&apos;t be edited
          here. <Link to="/create">Create it again from the picture</Link>.
        </p>
      </section>
    );
  }

  /** Take in a rebuilt circuit (from a preview or a change in words). */
  const takeRebuilt = (next: FlowchartData) => {
    setData(next);
    const c = circuitOf(next);
    if (c) setNetlistText(pretty(c.netlist));
    setNetlistChanged(false);
    setProblems([]);
    setDirty(true);
  };

  const check = async () => {
    if (busyRef.current || !netlistChanged) return;
    setProblems([]);
    setCheckStatus("");
    let parsed: Netlist;
    try {
      parsed = JSON.parse(netlistText);
    } catch (e) {
      setProblems([`The netlist isn't valid JSON: ${e instanceof Error ? e.message : String(e)}`]);
      return;
    }
    busyRef.current = true;
    setChecking(true);
    try {
      takeRebuilt(await previewCircuit(parsed, flowchartId));
      setDescriptionStale(true);
      setCheckStatus("The preview below now shows your netlist. Check the alt text and description, then save.");
      logResearchEvent({
        event_type: "Circuit_Edited",
        editor_mode: "circuit",
        flowchart_id: flowchartId,
        success: true,
        event_data: { source_page: "CircuitEditor", how: "json" },
      });
    } catch (e) {
      setProblems(circuitProblems(e));
    } finally {
      busyRef.current = false;
      setChecking(false);
    }
  };

  const change = async () => {
    const words = instruction.trim();
    if (!words || busyRef.current) return;
    // Change the circuit as it is in the netlist box, edits not yet checked included.
    let base: Netlist = circuit.netlist;
    if (netlistChanged) {
      try {
        base = JSON.parse(netlistText);
      } catch (e) {
        setChangeStatus("");
        setChangeError([
          `Your edits to the netlist aren't valid JSON, so nothing was changed: ${e instanceof Error ? e.message : String(e)}`,
        ]);
        return;
      }
    }
    busyRef.current = true;
    setChanging(true);
    setChangeError([]);
    setChangeWarnings([]);
    setChangeStatus("Changing the circuit. This usually takes under a minute…");
    try {
      const result = await editCircuitInWords(flowchartId, words, base);
      takeRebuilt(result.json_data as unknown as FlowchartData);
      const generated = {
        shortAlt: result.short_alt,
        sections: parseLongDescriptionMarkdown(result.summary ?? ""),
      };
      if (textEdited) setNewText(generated);
      else {
        setShortAlt(generated.shortAlt);
        setSections(generated.sections);
      }
      setDescriptionStale(false);
      setChangeWarnings(result.warnings ?? []);
      setInstruction("");
      setChangeStatus(
        `Changed: “${words}”. The preview below shows the new circuit${textEdited ? "" : " and its new description"}. Save to keep it.`
      );
      logResearchEvent({
        event_type: "Circuit_Edited",
        editor_mode: "circuit",
        flowchart_id: flowchartId,
        success: true,
        event_data: { source_page: "CircuitEditor", how: "prompt" },
      });
    } catch (e) {
      setChangeStatus("");
      setChangeError(circuitProblems(e));
    } finally {
      busyRef.current = false;
      setChanging(false);
    }
  };

  const save = async () => {
    if (busyRef.current || !dirty) return;
    busyRef.current = true;
    setSaving(true);
    setSaveStatus("");
    setSaveErrors([]);
    try {
      await apiFetch(`/flowcharts/${encodeURIComponent(flowchartId)}`, {
        method: "PUT",
        json: {
          json_data: circuitSavePayload(circuit),
          title: title.trim(),
          short_alt: shortAlt,
          summary,
        },
      });
      // The server rebuilt every view (and drew the LaTeX picture, where it can); show its copy.
      const saved = await apiFetch<{ json_data: FlowchartData }>(`/get/${encodeURIComponent(flowchartId)}`);
      if (circuitOf(saved.json_data)) setData(saved.json_data);
      setDirty(false);
      setSaveStatus("Saved.");
      logResearchEvent({
        event_type: "Save_Succeeded",
        editor_mode: "circuit",
        flowchart_id: flowchartId,
        success: true,
        event_data: { source_page: "CircuitEditor", diagram_type: "circuit" },
      });
    } catch (e) {
      setSaveErrors(circuitProblems(e));
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const saveSharing = async (next: { sharing: Sharing; imagePublic: boolean }) => {
    const updated = await apiFetch<{
      sharing: Sharing;
      image_public: boolean;
      is_published: boolean;
      public_slug: string | null;
    }>(`/flowcharts/${encodeURIComponent(flowchartId)}/sharing`, {
      method: "PUT",
      json: { sharing: next.sharing, image_public: next.imagePublic },
    });
    setSharing(updated.sharing);
    setImagePublic(updated.image_public);
    setIsPublished(updated.is_published);
    setPublicSlug(updated.public_slug);
  };

  const editText = (fn: () => void) => {
    fn();
    setTextEdited(true);
    setDescriptionStale(false);
    setDirty(true);
  };

  const v = circuit.validation;
  const notes = circuit.netlist.notes ?? [];
  const publicPath = isPublished && publicSlug ? `/p/${publicSlug}` : null;

  return (
    <div className="diagram-page">
      <div className="diagram-shell">
        <section className="diagram-main circuit-editor" aria-labelledby={`${id}-h`}>
          <h1 id={`${id}-h`}>Circuit editor</h1>

          <div className="circuit-editor__bar" role="region" aria-label="Circuit actions">
            <SharingControl
              compact
              sharing={sharing}
              imagePublic={imagePublic}
              hasImage={record.has_image}
              publicPath={publicPath}
              onSave={saveSharing}
              copyLabel="Copy permalink"
              showOpenLink={false}
              alwaysShowCopy
            />
            {dirty && <span className="status-chip status-chip--warn">Unsaved changes</span>}
            <button type="button" className="btn" onClick={save} aria-disabled={busy || !dirty}>
              {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
            </button>
            <span role="status" className="circuit-editor__status">
              {saveStatus}
            </span>
          </div>
          {saveErrors.length > 0 && (
            <div role="alert" className="summary-warning">
              <strong>The circuit wasn&apos;t saved:</strong>
              <ul>
                {saveErrors.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}

          <section aria-labelledby={`${id}-check`}>
            <h2 id={`${id}-check`}>Check the circuit</h2>
            <p className="circuit-hint">
              The AI model can misread a wire, a gate or a label. Compare what we read with your picture,
              and correct it below before you share it.
            </p>
            {readerWarnings.length + v.warnings.length + v.errors.length + notes.length > 0 && (
              <div className="summary-warning" role="status">
                <strong>Worth checking:</strong>
                <ul>
                  {[...v.errors, ...readerWarnings, ...v.warnings, ...notes].map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="circuit-editor__pictures">
              {imageUrl && (
                <figure>
                  <img className="circuit-render" src={imageUrl} alt="The picture you uploaded." />
                  <figcaption>Your picture</figcaption>
                </figure>
              )}
              <figure>
                <CircuitPicture circuit={circuit} shortAlt={shortAlt} />
                <figcaption>What we read</figcaption>
              </figure>
            </div>
          </section>

          <section aria-labelledby={`${id}-words`}>
            <h2 id={`${id}-words`}>Change the circuit in words</h2>
            <div className="create-field">
              <label htmlFor={`${id}-instruction`} className="create-label">
                What should change?
              </label>
              <textarea
                id={`${id}-instruction`}
                className="circuit-editor__textarea"
                rows={3}
                value={instruction}
                readOnly={changing}
                aria-describedby={`${id}-instruction-help`}
                onChange={(e) => setInstruction(e.target.value)}
              />
              <p id={`${id}-instruction-help`} className="circuit-hint">
                For example “G2 is an OR gate, not an AND gate” or “the second input of G3 comes from B”.
                The instruction and the circuit (not your picture) are sent to the AI model.
              </p>
            </div>
            <button type="button" className="btn" onClick={change} aria-disabled={busy || !instruction.trim()}>
              {changing ? "Changing…" : "Make the change"}
            </button>
            <p role="status">{changeStatus}</p>
            {changeError.length > 0 && (
              <div role="alert" className="summary-warning">
                <strong>The circuit wasn&apos;t changed:</strong>
                <ul>
                  {changeError.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
            {changeWarnings.length > 0 && (
              <ul>
                {changeWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby={`${id}-netlist`}>
            <h2 id={`${id}-netlist`}>Edit the netlist</h2>
            <details>
              <summary>Show the netlist (JSON)</summary>
              <p className="circuit-hint" id={`${id}-netlist-help`}>
                The circuit as data: its inputs, each gate or block with the signals into it, and the
                outputs. Every view is rebuilt from this. Gate types: AND, OR, NOT, NAND, NOR, XOR, XNOR,
                BUF, and blocks such as MUX, DFF and REG.
              </p>
              <label htmlFor={`${id}-netlist-text`} className="create-label">
                Netlist
              </label>
              <textarea
                id={`${id}-netlist-text`}
                className="circuit-editor__textarea circuit-editor__code"
                rows={16}
                spellCheck={false}
                value={netlistText}
                aria-describedby={`${id}-netlist-help`}
                onChange={(e) => {
                  setNetlistText(e.target.value);
                  setNetlistChanged(true);
                  setCheckStatus("");
                }}
              />
              <button type="button" className="btn" onClick={check} aria-disabled={busy || !netlistChanged}>
                {checking ? "Checking…" : "Check and preview"}
              </button>
              {netlistChanged && (
                <p className="circuit-hint">
                  Your netlist changes aren&apos;t in the preview yet. Save keeps the circuit the preview shows.
                </p>
              )}
              <p role="status">{checkStatus}</p>
              {problems.length > 0 && (
                <div role="alert" className="summary-warning">
                  <strong>The netlist can&apos;t be used yet:</strong>
                  <ul>
                    {problems.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
            </details>
          </section>

          <section aria-labelledby={`${id}-text`}>
            <h2 id={`${id}-text`}>Name, alt text and long description</h2>
            {descriptionStale && (
              <p className="summary-warning" role="note">
                You changed the netlist, so the alt text and long description may still describe the old
                circuit. Check them before you save, or describe the change under “Change the circuit in
                words” to have them rewritten.
              </p>
            )}
            {newText && (
              <div className="summary-warning" role="status">
                <p>
                  The circuit changed, and a new alt text and description were written for it. Yours are
                  kept until you choose.
                </p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setShortAlt(newText.shortAlt);
                    setSections(newText.sections);
                    setNewText(null);
                    setDirty(true);
                  }}
                >
                  Use the new text
                </button>{" "}
                <button type="button" className="btn btn--outline" onClick={() => setNewText(null)}>
                  Keep mine
                </button>
              </div>
            )}
            <div className="create-field">
              <label htmlFor={`${id}-title`} className="create-label">
                Name
              </label>
              <input
                id={`${id}-title`}
                className="create-input"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="create-field">
              <label htmlFor={`${id}-alt`} className="create-label">
                Alt text
              </label>
              <textarea
                id={`${id}-alt`}
                className="circuit-editor__textarea"
                rows={3}
                value={shortAlt}
                onChange={(e) => editText(() => setShortAlt(e.target.value))}
              />
            </div>
            <fieldset className="circuit-editor__sections">
              <legend>Long description</legend>
              {SECTION_KEYS.map((key) => (
                <div key={key} className="create-field">
                  <label htmlFor={`${id}-${key}`} className="create-label">
                    {LONG_DESCRIPTION_SECTION_META[key].title}
                  </label>
                  <textarea
                    id={`${id}-${key}`}
                    className="circuit-editor__textarea"
                    rows={3}
                    value={sections[key].text}
                    onChange={(e) =>
                      editText(() =>
                        setSections((s) => ({ ...s, [key]: { ...s[key], text: e.target.value } }))
                      )
                    }
                  />
                  <label className="create-check">
                    <input
                      type="checkbox"
                      checked={sections[key].included}
                      onChange={(e) =>
                        editText(() =>
                          setSections((s) => ({ ...s, [key]: { ...s[key], included: e.target.checked } }))
                        )
                      }
                    />
                    <span>Include in the long description</span>
                  </label>
                </div>
              ))}
            </fieldset>
          </section>

          <section aria-labelledby={`${id}-preview`}>
            <h2 id={`${id}-preview`}>Preview</h2>
            <p className="circuit-hint">
              What people will get on the shared page. Views drawn from the circuit update when you make a
              change or check the netlist; the LaTeX picture is drawn when you save.
            </p>
            <RepresentationBrowser
              data={data}
              diagramType="circuit"
              summary={summary}
              shortAlt={shortAlt}
              title={title}
              imageDataUrl={imageUrl}
              editPath={`/editor/${encodeURIComponent(flowchartId)}`}
            />
          </section>
        </section>
      </div>
    </div>
  );
}

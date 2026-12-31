// A saved described image, opened to change its name, alt text and long description. Save updates the
// same STEM image. The picture is shown if one was kept; it can't be replaced here (a different picture is
// a different STEM image).
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import { normalizeSharing, type Sharing } from "../../lib/sharing";
import { dataUrlToFile } from "../../features/create/writeDescription";
import SharingControl from "../SharingControl";
import DescribedFields from "./DescribedFields";
import type { FixedShapeRecord } from "./FixedShapeView";
import "../../pages/styles/CreatePage.css";

type Props = { record: FixedShapeRecord; guest?: boolean };

export default function DescribedEdit({ record, guest }: Props) {
  const id = useId();
  const [title, setTitle] = useState(record.title ?? "");
  const [altText, setAltText] = useState(record.short_alt ?? "");
  const [longText, setLongText] = useState(record.summary ?? "");
  const [saved, setSaved] = useState({ title: record.title ?? "", alt: record.short_alt ?? "", long: record.summary ?? "" });
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState("");
  const [altError, setAltError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState(false);
  const [sharing, setSharing] = useState<Sharing>(normalizeSharing(record.sharing));
  const [imagePublic, setImagePublic] = useState(!!record.image_public);
  const [publicPath, setPublicPath] = useState<string | null>(
    record.is_published && record.public_slug ? `/p/${record.public_slug}` : null
  );
  const altRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  // The kept picture, shown beside the words and used by "Write it for me".
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  useEffect(() => {
    if (!record.has_image) return;
    let cancelled = false;
    apiFetch<{ image_data_url?: string; image_mime?: string }>(`/get/${encodeURIComponent(record.flowchart_id)}/image`)
      .then((img) => {
        if (cancelled || !img?.image_data_url) return;
        setPictureUrl(img.image_data_url);
        setPicture(dataUrlToFile(img.image_data_url, "picture"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [record.flowchart_id, record.has_image]);

  const changed = title !== saved.title || altText !== saved.alt || longText !== saved.long;
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  async function save() {
    if (saving) return;
    if (!title.trim()) {
      setTitleError(true);
      titleRef.current?.focus();
      return;
    }
    if (!altText.trim()) {
      setAltError("Write a short description of the picture.");
      altRef.current?.focus();
      return;
    }
    setProblem("");
    setDone(false);
    setSaving(true);
    try {
      await apiFetch(`/flowcharts/${encodeURIComponent(record.flowchart_id)}`, {
        method: "PUT",
        json: { title: title.trim(), short_alt: altText.trim(), summary: longText },
      });
      setSaved({ title, alt: altText, long: longText });
      setDone(true);
    } catch (e) {
      const raw = e instanceof Error ? e.message : "";
      setProblem(`We couldn’t save it: ${raw.replace(/^\d{3}[^:]*:\s*/, "") || "try again"}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="diagram-page">
      <div className="diagram-shell">
        <section className="diagram-main" aria-labelledby={`${id}-h`}>
          <h1 id={`${id}-h`}>{saved.title || "Described image"}</h1>
          <p>
            <Link to="/dashboard">Back to my images</Link>
            {publicPath && (
              <>
                {" · "}
                <Link to={publicPath}>Open the shared page</Link>
              </>
            )}
          </p>
          <div className={pictureUrl ? "create-described" : undefined}>
            <div className={pictureUrl ? "create-described__fields" : undefined}>
              <div className="create-field">
                <label className="create-label" htmlFor={`${id}-name`}>
                  Name
                </label>
                <input
                  id={`${id}-name`}
                  ref={titleRef}
                  className="create-input"
                  value={title}
                  autoComplete="off"
                  aria-required="true"
                  aria-invalid={titleError && !title.trim() ? true : undefined}
                  aria-describedby={titleError && !title.trim() ? `${id}-name-error` : undefined}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (e.target.value.trim()) setTitleError(false);
                  }}
                />
                {titleError && !title.trim() && (
                  <p id={`${id}-name-error`} className="create-error">
                    Enter a name. It is how you will find this STEM image again.
                  </p>
                )}
              </div>

              <DescribedFields
                id={id}
                altText={altText}
                onAltText={setAltText}
                longText={longText}
                onLongText={setLongText}
                altRef={altRef}
                altError={altError}
                onAltTyped={() => setAltError(null)}
                picture={picture}
                noPictureReason="AI needs a picture, and no picture was kept for this STEM image."
                signedIn={!guest}
                onNeedAccount={() => undefined}
                nextStep="Save"
                sourcePage="DescribedEdit"
                saveStatus={changed ? "Changed since saved. Save to update." : done ? "Saved." : ""}
              />

              {problem && (
                <p role="alert" className="create-error">
                  {problem}
                </p>
              )}
              <div className="create-actions">
                <button type="button" className="btn" onClick={() => void save()} aria-disabled={saving || undefined}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>

              <div className="create-field">
                <span className="create-label">Who can see it</span>
                <SharingControl
                  sharing={sharing}
                  imagePublic={imagePublic}
                  hasImage={!!record.has_image}
                  publicPath={publicPath}
                  disabled={guest}
                  onSave={async (next) => {
                    const updated = await apiFetch<{
                      sharing: Sharing;
                      image_public: boolean;
                      is_published: boolean;
                      public_slug: string | null;
                    }>(`/flowcharts/${encodeURIComponent(record.flowchart_id)}/sharing`, {
                      method: "PUT",
                      json: { sharing: next.sharing, image_public: next.imagePublic },
                    });
                    setSharing(updated.sharing);
                    setImagePublic(updated.image_public);
                    setPublicPath(updated.is_published && updated.public_slug ? `/p/${updated.public_slug}` : null);
                  }}
                />
              </div>
            </div>
            {pictureUrl && (
              <figure className="create-described__picture">
                <img src={pictureUrl} alt={altText.trim() || "The picture to describe"} />
                <figcaption>Your picture</figcaption>
              </figure>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

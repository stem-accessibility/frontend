// src/features/charts/pages/Charts.tsx
import BackToOriginal from "../../diff/BackToOriginal";
import React, { useState, useEffect, Suspense } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { DEFAULT_SHARING, type Sharing } from "../../../lib/sharing";
import type { ParsedDataset, SonificationConfig, SonificationPresetId } from "../../../types/types";
import { useChartPictureRead, type ChartExtractionResult } from "../components/useChartPictureRead";
import { ColumnMappingPanel } from "../components/ColumnMappingPanel";
import { SonificationPlayer } from "../components/SonificationPlayer";
import SharingControl from "../../../components/SharingControl";
import { SaveBar } from "../components/SaveBar";
import { createChart, updateChart, loadChart, setChartSharing, saveProblem, type SavedChartRow } from "../services/saveChart";
import VisualChart from "../components/VisualChart";
import ChartDataTable from "../components/ChartDataTable";
import {
  SONIFICATION_PRESETS,
  getChartTypeForPreset,
} from "../sonification/sonificationPresets";
import './Charts.css';
import { autoMapColumnsForPreset } from "../sonification/autoMap";
import { buildChartView } from "../services/chartView";
import { useAuth } from "../../../auth/AuthProvider";
import { ChartOptionsPanel } from "../components/ChartOptionsPanel";
import { PRESET_COLUMN_REQUIREMENTS } from "../sonification/presets";
import { chartCache, graphCache, thumbCache } from "../../../components/dashboard/thumbCache";

// Olli (and its styles) load only when a chart is shown, so they stay out of the main bundle.
const OlliView = React.lazy(() => import("../olli/OlliView"));
const DEFAULT_CONFIG: SonificationConfig = {
  timeColumn: "time",
  valueColumn: "value",
  preset: "line",
};

type Handoff = {
  title: string | null;
  file: File | null;
  choice: "local" | "ai";
  dataset: ParsedDataset | null;
  preset: SonificationPresetId | null;
  /** From Upload or Create: who can see it, and whether the original picture is kept and shown. */
  sharing: Sharing;
  keepImage: boolean;
  imagePublic: boolean;
  /** A chart already saved, opened for editing. */
  saved?: {
    id: string;
    config: SonificationConfig;
    sharedPath: string | null;
    edited?: boolean;
    sharing: Sharing;
    imagePublic: boolean;
    hasImage: boolean;
    /** A copy of a shared figure: where it came from. */
    clonedFromSlug?: string | null;
  } | null;
};

/** Seconds since `active` last became true. Not announced: it is only for the eye. */
function useElapsedSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return;
    setSeconds(0);
    const started = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return seconds;
}

function usePictureUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setUrl(null);
      return;
    }
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url;
}

/**
 * Visualizations: the table, chart, outline and sound for a chart, with a link to share it. It is reached
 * from Upload (a picture, read here) or from Create (data already loaded). With neither, there is nothing to
 * show, so it goes to Upload.
 */
export default function Charts() {
  const [params] = useSearchParams();
  const rowId = params.get("row");
  if (rowId) return <SavedChartPage rowId={rowId} />;
  return <FromHandoff />;
}

/** A chart already saved, opened to correct and save again. */
function SavedChartPage({ rowId }: { rowId: string }) {
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadChart(rowId)
      .then((row) => {
        if (!live) return;
        const d = row.json_data;
        if (row.flowchart_type !== "chart" || !d?.dataset || !d.config) {
          setProblem("This is not a chart that can be opened here.");
          return;
        }
        setHandoff({
          title: row.title ?? null,
          file: null,
          choice: "local",
          dataset: d.dataset,
          preset: null,
          sharing: row.sharing ?? DEFAULT_SHARING,
          keepImage: false,
          imagePublic: false,
          saved: {
            id: row.flowchart_id,
            config: d.config,
            sharedPath: row.is_published && row.public_slug ? `/p/${row.public_slug}` : null,
            sharing: row.sharing ?? DEFAULT_SHARING,
            imagePublic: !!row.image_public,
            hasImage: !!row.has_image,
            clonedFromSlug: row.cloned_from_slug ?? null,
          },
        });
      })
      .catch((e) => live && setProblem(saveProblem(e) || "We couldn’t open this chart."));
    return () => {
      live = false;
    };
  }, [rowId]);
  if (problem)
    return (
      <div className="charts-page">
        <h1>Visualizations</h1>
        <p role="alert" className="error-banner">
          {problem}
        </p>
        <p>
          <Link to="/dashboard">Back to my figures</Link>
        </p>
      </div>
    );
  if (!handoff)
    return (
      <div className="charts-page">
        <h1>Visualizations</h1>
        <p role="status">Opening the chart…</p>
      </div>
    );
  return <Visualizations handoff={handoff} />;
}

function FromHandoff() {
  const navState = useLocation().state as
    | {
        title?: unknown;
        file?: unknown;
        choice?: unknown;
        dataset?: unknown;
        preset?: unknown;
        sharing?: unknown;
        keepImage?: unknown;
        imagePublic?: unknown;
        row?: unknown;
        config?: unknown;
      }
    | null;
  const title = typeof navState?.title === "string" && navState.title.trim() ? navState.title.trim() : null;
  const file = navState?.file instanceof File ? navState.file : null;
  const dataset =
    navState?.dataset &&
    typeof navState.dataset === "object" &&
    Array.isArray((navState.dataset as ParsedDataset).columns) &&
    Array.isArray((navState.dataset as ParsedDataset).rows)
      ? (navState.dataset as ParsedDataset)
      : null;
  const preset =
    typeof navState?.preset === "string" && navState.preset in SONIFICATION_PRESETS
      ? (navState.preset as SonificationPresetId)
      : null;
  const choice = navState?.choice === "ai" ? "ai" : "local";

  if (!file && !dataset) return <Navigate to="/upload" replace />;
  const sharing: Sharing =
    navState?.sharing === "public" || navState?.sharing === "private" || navState?.sharing === "link"
      ? navState.sharing
      : DEFAULT_SHARING;
  const keepImage = navState?.keepImage === true;
  const imagePublic = navState?.imagePublic === true;
  // Back from correcting a saved chart's data in Create: it is still that saved chart.
  const row = navState?.row as
    | { id?: unknown; sharedPath?: unknown; sharing?: unknown; imagePublic?: unknown; hasImage?: unknown; clonedFromSlug?: unknown }
    | undefined;
  const config = navState?.config as SonificationConfig | undefined;
  let remappedConfig = config;
  if (dataset && config) {
    const mapped = autoMapColumnsForPreset(dataset, config.preset);
    remappedConfig = {
      ...config,
      valueColumn: dataset.columns.includes(config.valueColumn ?? "") ? config.valueColumn : mapped.valueColumn ?? null,
      timeColumn: dataset.columns.includes(config.timeColumn ?? "") ? config.timeColumn : mapped.timeColumn,
      categoryColumn: dataset.columns.includes(config.categoryColumn ?? "") ? config.categoryColumn : mapped.categoryColumn,
    };
  }
  const saved =
    dataset && typeof row?.id === "string" && remappedConfig
      ? {
          id: row.id,
          config: remappedConfig,
          sharedPath: typeof row.sharedPath === "string" ? row.sharedPath : null,
          edited: true,
          sharing: row.sharing === "public" || row.sharing === "private" || row.sharing === "link" ? row.sharing : DEFAULT_SHARING,
          imagePublic: row.imagePublic === true,
          hasImage: row.hasImage === true,
          clonedFromSlug: typeof row.clonedFromSlug === "string" ? row.clonedFromSlug : null,
        }
      : null;
  return <Visualizations handoff={{ title, file, choice, dataset, preset, sharing, keepImage, imagePublic, saved }} />;
}

function Visualizations({ handoff }: { handoff: Handoff }) {
  const { title: startingTitle, file, choice } = handoff;
  const { user, isLoading: authLoading } = useAuth();

  const initialPreset = handoff.preset ?? "line";
  const [dataset, setDataset] = useState<ParsedDataset | null>(handoff.dataset);
  const [config, setConfig] = useState<SonificationConfig>(() =>
    handoff.saved
      ? handoff.saved.config
      : {
    ...DEFAULT_CONFIG,
    ...(handoff.dataset ? autoMapColumnsForPreset(handoff.dataset, initialPreset) : {}),
    preset: initialPreset,
    title: startingTitle,
  });
  // Once saved: the row, its shared page, and the content as saved (to tell whether it was changed since).
  const [savedRow, setSavedRow] = useState<{ id: string; sharedPath: string | null; key: string } | null>(
    handoff.saved
      ? { id: handoff.saved.id, sharedPath: handoff.saved.sharedPath, key: handoff.saved.edited ? "edited" : "" }
      : null
  );
  // Who can see it: chosen before the first save (it is used then), changed at once once saved.
  const [sharing, setSharing] = useState<Sharing>(handoff.saved?.sharing ?? handoff.sharing);
  const [imagePublic, setImagePublic] = useState(handoff.saved?.imagePublic ?? handoff.imagePublic);
  const hasKeptPicture = handoff.saved ? handoff.saved.hasImage : handoff.keepImage && !!file;
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the table came from a picture of a chart, so the page can say its values may be approximate.
  const [imageNote, setImageNote] = useState<string | null>(null);

  const handleChartImageRead = (result: ChartExtractionResult, picked: File) => {
    const data = { columns: result.dataset.columns, rows: result.dataset.rows, name: picked.name } as ParsedDataset;
    setDataset(data);
    setError(null);
    const named = result.config.preset as SonificationPresetId | null | undefined;
    const known = named && named in SONIFICATION_PRESETS ? named : null;
    const use = known ?? config.preset;
    setConfig((prev) => ({
      ...prev,
      ...autoMapColumnsForPreset(data, use),
      preset: use,
      title: result.config.title ?? startingTitle,
      xLabel: result.config.xLabel ?? null,
      yLabel: result.config.yLabel ?? null,
      categoryOrder: "data",
    }));
    setImageNote(
      result.values_are_estimated
        ? "These values were read from an image of a chart and may be approximate. Check them against the original before relying on them."
        : "These values were read from an image of a chart. Check them against the original."
    );
  };

  const read = useChartPictureRead({ file, choice, signedIn: !!user, authLoading, onExtracted: handleChartImageRead });
  const seconds = useElapsedSeconds(read.phase === "reading" && !authLoading);
  const pictureUrl = usePictureUrl(file);

  // What would be saved now. A saved chart opened for editing counts as unchanged until it is first edited.
  const contentKey = JSON.stringify({ dataset, config });
  useEffect(() => {
    setSavedRow((prev) => (prev && prev.key === "" ? { ...prev, key: contentKey } : prev));
    // Only the first render of an opened chart sets its baseline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const changedSinceSave = !!savedRow && savedRow.key !== contentKey;

  const handleSave = async () => {
    if (isSaving) return;
    if (!user) {
      setError("Create an account to save this chart.");
      return;
    }
    if (!dataset || !config.valueColumn) {
      setError("There is no data to save yet.");
      return;
    }
    try {
      setIsSaving(true);
      setError(null);
      const body = { dataset, config, title: chartTitle || undefined };
      let row: SavedChartRow;
      if (savedRow) {
        row = await updateChart(savedRow.id, body);
        thumbCache.delete(savedRow.id);
        chartCache.delete(savedRow.id);
        graphCache.delete(savedRow.id);
        if (savedRow.sharedPath) {
          const publicId = `p:${savedRow.sharedPath.replace(/^\/p\//, "")}`;
          thumbCache.delete(publicId);
          chartCache.delete(publicId);
          graphCache.delete(publicId);
        }
      } else {
        row = await createChart({
          ...body,
          sharing,
          picture: handoff.keepImage ? file : null,
          imagePublic,
        });
      }
      setSavedRow({
        id: row.flowchart_id,
        sharedPath: row.is_published && row.public_slug ? `/p/${row.public_slug}` : savedRow?.sharedPath ?? null,
        key: contentKey,
      });
    } catch (e) {
      setError(saveProblem(e));
    } finally {
      setIsSaving(false);
    }
  };

  const view = React.useMemo(() => (dataset ? buildChartView(dataset, config) : null), [dataset, config]);
  const req = PRESET_COLUMN_REQUIREMENTS[config.preset];
  const categoryField = view?.categoryField ?? null;
  const chartRows = view?.chartRows ?? [];
  const chartTitle = view?.title;
  const xLabel = view?.xLabel;
  const yLabel = view?.yLabel;
  const olliSpec = view?.olliSpec ?? null;
  const ready = !!dataset && !!config.valueColumn;

  return (
    // The app shell already provides the page's one <main>; a second one is a duplicate landmark.
    <div className="charts-page">
      <BackToOriginal slug={handoff.saved?.clonedFromSlug} />
      <div className="charts-header">
        <h1>Visualizations</h1>
      </div>

      {/* One line says where the reading is. Only the words are announced, not the seconds counter. */}
      {file && read.phase === "reading" && (
        <p role="status" className="hint">
          {authLoading ? (
            "Checking sign-in."
          ) : (
            <>
              Processing the chart.{" "}
              <span aria-hidden="true" className="charts-reading__timer">
                {seconds} s
              </span>
            </>
          )}
        </p>
      )}
      {file && read.phase === "done" && (
        <p role="status" className="hint">
          {read.text}
        </p>
      )}
      {file && read.phase === "failed" && (
        <div role="alert" className="error-banner">
          <p>{read.text}</p>
          {/* The message points to a CSV, so this is how to get there: Create's chart form, with the name kept. */}
          <p>
            <Link to="/create" state={{ chart: true, title: startingTitle ?? undefined }}>
              Enter the data as a CSV file
            </Link>
          </p>
        </div>
      )}
      {read.warnings.length > 0 && (
        <ul className="charts-warnings">
          {read.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {error && (
        <div role="alert" className="error-banner">
          {error}
        </div>
      )}

      <section className="charts-layout">
        <div className="charts-left">
          {ready && dataset && (
            <p>
              {/* A misread value cannot be fixed on this page: the table goes back to Create to be corrected. */}
              <Link
                to="/create"
                state={{
                  dataset,
                  preset: config.preset,
                  title: config.title ?? undefined,
                  // A saved chart stays the same figure when its data is corrected.
                  ...(savedRow ? { row: { id: savedRow.id, sharedPath: savedRow.sharedPath, sharing, imagePublic, hasImage: hasKeptPicture, clonedFromSlug: handoff.saved?.clonedFromSlug ?? null }, config } : {}),
                }}
              >
                Edit data
              </Link>
            </p>
          )}

          {ready && dataset && (
            <details className="charts-fold">
              <summary>Adjust columns and labels</summary>
              <ColumnMappingPanel dataset={dataset} config={config} onChange={setConfig} />
              <ChartOptionsPanel
                config={config}
                onChange={setConfig}
                showCategoryOrder={req.needsCategory}
                xDefault={categoryField && dataset.columns.includes(categoryField) ? categoryField : "Row"}
                yDefault={config.valueColumn ?? "Value"}
              />
            </details>
          )}

          {ready && dataset && config.valueColumn && (
            <section className="card" aria-labelledby="visual-chart-heading">
              <h2 id="visual-chart-heading">Visual chart</h2>
              <VisualChart
                rows={chartRows}
                xField={config.categoryColumn || config.timeColumn || "__index"}
                yField={config.valueColumn}
                chartType={getChartTypeForPreset(config.preset)}
                title={chartTitle}
                xLabel={xLabel}
                yLabel={yLabel}
              />
            </section>
          )}

          {ready && (
            <div id="chart-audio">
              <SonificationPlayer dataset={dataset} config={config} disabled={!ready} />
            </div>
          )}

          {olliSpec && (
            <section className="card" aria-labelledby="navigable-chart-heading">
              <h2 id="navigable-chart-heading">Navigable chart</h2>
              <p className="hint">
                Use the arrow keys to move: Up and Down change level, Left and Right move between items. Press ? for
                all keys and t to open the data as a table.
              </p>
              <Suspense fallback={<p role="status">Loading navigable chart…</p>}>
                <OlliView spec={olliSpec} label="Navigable chart" />
              </Suspense>
            </section>
          )}

          {dataset && dataset.rows.length > 0 && (
            <section className="card" aria-labelledby="chart-data-heading">
              <h2 id="chart-data-heading">Data table</h2>
              {imageNote && <p className="hint">{imageNote}</p>}
              <ChartDataTable
                dataset={dataset}
                caption={
                  chartTitle
                    ? `Data for ${chartTitle}`
                    : dataset.name
                      ? `Data from ${dataset.name}`
                      : "Chart data"
                }
              />
            </section>
          )}

          {ready && (
            <SaveBar
              sharing={sharing}
              visibility={
                <SharingControl
                  sharing={sharing}
                  imagePublic={imagePublic}
                  hasImage={hasKeptPicture}
                  disabled={!user}
                  hint={savedRow ? undefined : "Used when you save."}
                  doneMessage={savedRow ? "Saved." : "Chosen. It is used when you save."}
                  onSave={async (next) => {
                    if (!savedRow) {
                      setSharing(next.sharing);
                      setImagePublic(next.imagePublic);
                      return;
                    }
                    const updated = await setChartSharing(savedRow.id, next);
                    setSharing(updated.sharing);
                    setImagePublic(updated.image_public);
                    setSavedRow({
                      ...savedRow,
                      sharedPath: updated.is_published && updated.public_slug ? `/p/${updated.public_slug}` : null,
                    });
                    thumbCache.delete(savedRow.id);
                  }}
                />
              }
              sharedUrl={savedRow?.sharedPath ? `${window.location.origin}${savedRow.sharedPath}` : null}
              saved={!!savedRow}
              changed={changedSinceSave}
              onSave={handleSave}
              isSaving={isSaving}
              disabled={!user}
              note={
                !user ? (
                  <p>
                    Create an account to save this chart.{" "}
                    {/* A new tab, so the data and settings on this page are not lost. */}
                    <a href="/login?mode=signup" target="_blank" rel="noopener noreferrer">
                      Log in or sign up<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    , then come back here and save it.
                  </p>
                ) : undefined
              }
            />
          )}
        </div>

        {pictureUrl && file && (
          <div className="charts-right">
            <figure>
              <img
                className="charts-reading__picture"
                src={pictureUrl}
                alt={`The chart image you chose: ${file.name}`}
              />
              <figcaption>Original image</figcaption>
            </figure>
          </div>
        )}
      </section>
    </div>
  );
}

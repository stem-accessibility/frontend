// src/features/charts/pages/Charts.tsx
import React, { useState, useEffect, Suspense } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import type { ParsedDataset, SonificationConfig, SonificationPresetId } from "../../../types/types";
import { useChartPictureRead, type ChartExtractionResult } from "../components/useChartPictureRead";
import { ColumnMappingPanel } from "../components/ColumnMappingPanel";
import { SonificationPlayer } from "../components/SonificationPlayer";
import { PermalinkBar } from "../components/PermalinkBar";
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
import { apiFetch } from "../../../lib/api";
import { ChartOptionsPanel } from "../components/ChartOptionsPanel";
import { PRESET_COLUMN_REQUIREMENTS } from "../sonification/presets";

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
  const navState = useLocation().state as
    | { title?: unknown; file?: unknown; choice?: unknown; dataset?: unknown; preset?: unknown }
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
  return <Visualizations handoff={{ title, file, choice, dataset, preset }} />;
}

function Visualizations({ handoff }: { handoff: Handoff }) {
  const { title: startingTitle, file, choice } = handoff;
  const { user, isLoading: authLoading } = useAuth();

  const initialPreset = handoff.preset ?? "line";
  const [dataset, setDataset] = useState<ParsedDataset | null>(handoff.dataset);
  const [config, setConfig] = useState<SonificationConfig>(() => ({
    ...DEFAULT_CONFIG,
    ...(handoff.dataset ? autoMapColumnsForPreset(handoff.dataset, initialPreset) : {}),
    preset: initialPreset,
    title: startingTitle,
  }));
  // The shared link for the chart as it was when the author pressed "Create permalink".
  const [permalinkUrl, setPermalinkUrl] = useState<string | null>(null);
  const [isSavingPermalink, setIsSavingPermalink] = useState(false);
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
        ? "These values were read from a picture of a chart and may be approximate. Check them against the original before relying on them."
        : "These values were read from a picture of a chart. Check them against the original."
    );
  };

  const read = useChartPictureRead({ file, choice, signedIn: !!user, authLoading, onExtracted: handleChartImageRead });
  const seconds = useElapsedSeconds(read.phase === "reading" && !authLoading);
  const pictureUrl = usePictureUrl(file);

  // A link describes the chart as it was saved, so editing anything makes the old one stale.
  useEffect(() => {
    setPermalinkUrl(null);
  }, [dataset, config]);

  const handlePermalinkCreate = async () => {
    if (!user) {
      setError("Create an account to save a link to this chart.");
      return;
    }
    if (!dataset || !config.valueColumn) {
      setError("There is no data to save yet.");
      return;
    }
    try {
      setIsSavingPermalink(true);
      setError(null);
      const saved = await apiFetch<{ public_url: string | null }>("/charts", {
        method: "POST",
        json: {
          dataset,
          config,
          title: chartTitle || undefined,
          sharing: "link",
        },
      });
      if (!saved.public_url) throw new Error("The chart was saved but no link was returned.");
      setPermalinkUrl(`${window.location.origin}${saved.public_url}`);
    } catch (e) {
      // apiFetch errors look like "400 BAD REQUEST: <server message>"; show only the message.
      const raw = e instanceof Error ? e.message : "";
      setError(raw.replace(/^\d{3}[^:]*:\s*/, "") || "Something went wrong creating the permalink.");
    } finally {
      setIsSavingPermalink(false);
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
              <Link to="/create" state={{ dataset, preset: config.preset, title: config.title ?? undefined }}>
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
            <PermalinkBar
              permalinkUrl={permalinkUrl}
              onCreatePermalink={handlePermalinkCreate}
              isSaving={isSavingPermalink}
              disabled={!user}
              note={
                !user ? (
                  <p>
                    Create an account to save a link.{" "}
                    {/* A new tab, so the data and settings on this page are not lost. */}
                    <a href="/login?mode=signup" target="_blank" rel="noopener noreferrer">
                      Log in or sign up<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    , then come back here and create the link.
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
                alt={`The chart picture you chose: ${file.name}`}
              />
              <figcaption>Original picture</figcaption>
            </figure>
          </div>
        )}
      </section>
    </div>
  );
}

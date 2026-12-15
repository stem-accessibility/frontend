// src/sonification/erieClient.ts
// erieClient.ts
// src/sonification/erieClient.ts
import * as Erie from "erie-web";
import type { ParsedDataset, SonificationConfig } from "../types/types";

/** Thrown when no row has a number to play, e.g. the wrong column is chosen. */
export class NoPlayableRowsError extends Error {}

const isBlank = (v: unknown) => v === null || v === undefined || String(v).trim() === "";

/** Rows with at least one non-blank cell (Papaparse often gives an empty one at the end). */
function dataRows(dataset: ParsedDataset) {
  return dataset.rows.filter((row) => Object.values(row ?? {}).some((v) => !isBlank(v)));
}

/** How many rows hold any data; rows left out of the sonification are counted against this. */
export function countDataRows(dataset: ParsedDataset): number {
  return dataRows(dataset).length;
}

// A blank cell has no value. Number(null) and Number("") are 0, which would play a blank as a
// low note, so blanks become NaN and the row is left out.
const toNumber = (raw: unknown) =>
  typeof raw === "number" ? raw : isBlank(raw) ? NaN : Number(raw);

// Helper: sanitize rows for Erie
function buildCleanRows(
  dataset: ParsedDataset,
  valueField: string,
  timeField?: string | null
) {
  return dataRows(dataset)
    // 2) Map to numeric values + synthetic index
    .map((row, index) => {
      const numericValue = toNumber((row as any)[valueField]);

      let numericTime: number;
      if (timeField) {
        numericTime = toNumber((row as any)[timeField]);
      } else {
        // If no time column selected, just use the row index as time
        numericTime = index;
      }

      return {
        ...row,
        __index: index, // keep index around just in case
        [valueField]: numericValue,
        __time: numericTime,
      };
    })
    // 3) Filter out any rows with non-finite numbers
    .filter((row) => {
      const v = (row as any)[valueField];
      const t = (row as any).__time;
      return Number.isFinite(v) && Number.isFinite(t);
    });
}
/** The field Erie reads aloud as the time mapping when there is no time column. */
export const ROW_ORDER = "row order";

/** `base`, or `base 2`, `base 3`… if the data already has a column of that name. */
function unusedName(base: string, columns: string[]): string {
  const taken = new Set(columns);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

// Build a single-stream JSON spec in the shape Erie expects
// https://see-mike-out.github.io/erie-documentation/docs/stream/stream.html
export function buildErieSpecFromConfig(
  dataset: ParsedDataset,
  config: SonificationConfig
) {
  const { name } = dataset;
 const valueField = config.valueColumn ?? "value";
// No time column means "use row order"; buildCleanRows then fills __time from the row index.
const timeField = config.timeColumn || null;


  if (!valueField) {
    throw new Error("Missing valueColumn for sonification.");
  }

  const rows = buildCleanRows(dataset, valueField, timeField);

  if (!rows.length) {
    throw new NoPlayableRowsError("No valid numeric rows found for sonification.");
  }

  // Erie names the time field aloud ("The … is mapped to time"), so with no time column the row
  // position goes in a field with a readable name, not the internal __time.
  const rowOrderField = timeField ? null : unusedName(ROW_ORDER, dataset.columns ?? []);
  const cleanRows = rowOrderField ? rows.map((r) => ({ ...r, [rowOrderField]: r.__time })) : rows;

  // 2) Compute value domain [min, max] for pitch scaling
  const values = cleanRows.map((r) => (r as any)[valueField] as number);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);

  // Erie reads the ends of this domain aloud ("The minimum value … is mapped to", with the lowest
  // tone), so they are the data's own lowest and highest values, not padded ones. When every
  // value is the same, the domain must still have a width: the value sits in the middle.
  // Floating-point noise such as -0.30000000000000004 is rounded away.
  const tidy = (x: number) => Number(x.toPrecision(6));
  const domain: [number, number] =
    maxVal > minVal ? [minVal, maxVal] : [tidy(minVal - 1), tidy(maxVal + 1)];


  const spec = {
    // Top-level stream spec (single sonification)
    title: name ?? "Uploaded dataset",
    // No description: Erie already reads each mapping aloud ("The v is mapped to pitch…"), so a
    // description saying the same thing was heard twice.

    // Data: we pass tidy rows directly
    // https://see-mike-out.github.io/erie-documentation/docs/data/data.html
    data: {
      values: cleanRows,
    },

    // Very simple tone, discrete notes
    tone: {
      type: "default",    // built-in tone
      continued: false,   // discrete tones, not continuous
    },

    // Encoding: time + pitch (+ constant loudness)
    // https://see-mike-out.github.io/erie-documentation/docs/encoding/encoding.html
    encoding: {
      time: {
        field: timeField ?? rowOrderField,
        type: "quantitative",
        scale: {
          length: 5,      // total sonification length in seconds
        },
      },
      pitch: {
        field: valueField,
        type: "quantitative",
        scale: {
          domain,            // [min, max] of your "value" column
          range: [220, 880], // Hz: roughly A3 → A5
          polarity: "positive",
        },
      },
      loudness: {
        value: 0.8,
      },
    },

    // Erie would start with "To stop playing the sonification, press the X key." every time. The
    // player says how to stop on the page instead (its hint, read with the Play button).
    config: { skipStartSpeech: true },
  };

  return spec;
}

// Compile & play using Erie’s compiler + player APIs.
// https://see-mike-out.github.io/erie-documentation/docs/how-to-use/compiler-api.html
// https://see-mike-out.github.io/erie-documentation/docs/how-to-use/player.html
let currentSequence: any = null;

/**
 * Stop whatever is playing: Erie's sequence, and the browser's speech. Safe to call when nothing
 * plays. Erie's SequenceStream stops with stopQueue(); its queue closes the current tone or
 * cancels the current speech and plays nothing after it.
 */
export function stopSonification(): void {
  try {
    if (typeof currentSequence?.stopQueue === "function") currentSequence.stopQueue();
    else currentSequence?.stop?.();
  } catch (e) {
    console.error("[ErieClient] stop failed:", e);
  }
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  currentSequence = null;
}

/** One thing Erie will do, in order: say something, or play tones for some seconds. */
export type SonificationStep = { speech: string; speechRate: number } | { toneSeconds: number };

export interface PreparedSonification {
  /** Everything Erie will say and play, in order, read from its compiled queue. */
  steps: SonificationStep[];
  /** Plays it. Resolves when playback has finished, so the player can say "Playing…" until then. */
  play: () => Promise<void>;
}

/**
 * Erie speaks with the browser's speech at rate 1 unless a step says otherwise. Typical English
 * voices read about 14 to 16 characters a second at rate 1; this errs on the slow side.
 */
const CHARS_PER_SECOND = 12;

/** About how long the steps take to play, in seconds. */
export function estimateSeconds(steps: SonificationStep[]): number {
  return steps.reduce(
    (sum, step) =>
      sum + ("speech" in step ? step.speech.length / (CHARS_PER_SECOND * step.speechRate) : step.toneSeconds),
    0
  );
}

const toneSeconds = (item: any): number => {
  if (Array.isArray(item.sounds)) {
    const ends = item.sounds.map((s: any) => (s.time ?? 0) + (s.duration ?? 0));
    return ends.length ? Math.max(...ends) : 0;
  }
  if (Array.isArray(item.overlays)) return Math.max(0, ...item.overlays.map(toneSeconds));
  return typeof item.duration === "number" ? item.duration : 0;
};

/**
 * Compile the sonification and read what Erie will say and play, without playing it. Speech
 * items are Erie's own text (the title, the mappings, "Start playing.", "Finished."), so their length tells the player how long to wait.
 */
export async function prepareSonification(
  dataset: ParsedDataset,
  config: SonificationConfig
): Promise<PreparedSonification> {
  const spec = buildErieSpecFromConfig(dataset, config);
  const sequence: any = await (Erie as any).compileAudioGraph(spec);
  // playQueue() prerenders first if this has not run, so doing it here changes nothing it plays.
  const queue: any = await sequence.prerender?.();
  const steps: SonificationStep[] = (queue?.queue ?? []).map((item: any): SonificationStep =>
    item.type === "text"
      ? {
          speech: String(item.text?.speech ?? item.text ?? ""),
          speechRate: item.text?.speechRate ?? item.speechRate ?? 1,
        }
      : { toneSeconds: toneSeconds(item) }
  );

  const play = async () => {
    currentSequence = sequence;
    if (typeof sequence.playQueue === "function") await sequence.playQueue();
    else if (typeof sequence.play === "function") await sequence.play();
    else throw new Error("Erie SequenceStream has no play method.");
  };
  return { steps, play };
}

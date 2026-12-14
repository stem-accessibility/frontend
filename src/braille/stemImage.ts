// The braille file for one STEM image, built the same way on shared pages and in Export.

import type { FlowchartData } from "../types/types";
import { buildBrailleDocument, type BrailleDocument } from "./document";
import { flowchartKey } from "./tactileKey";
import { circuitOf } from "../lib/circuitData";

export type StemImageBrailleInput = {
  title?: string | null;
  shortAlt?: string | null;
  /** Long description as Markdown. */
  summary?: string | null;
  data: FlowchartData;
  /**
   * Include the key of the numbered tactile graphic. Leave it off when the tactile view prints
   * the values themselves in braille (data structures with short labels), since that graphic
   * has no key.
   */
  includeKey: boolean;
  /** Shared page address, written into the transcriber's note. */
  source?: string | null;
};

/** The paragraph before a circuit's key, which lists the parts the way its key page does. */
export const CIRCUIT_KEY_INTRO =
  "The key page lists the circuit's inputs, then each part with where its inputs come from, then each output and, for a circuit with a clock, the next state of each flip-flop.";

export function stemImageBraille(input: StemImageBrailleInput): BrailleDocument {
  // A circuit's tactile graphic is drawn by the backend with its own key; the flowchart key of
  // its projection would number shapes that are not on that graphic.
  const circuit = circuitOf(input.data);
  const circuitKey = circuit ? (circuit.tactile.key ?? []) : null;
  return buildBrailleDocument({
    title: input.title?.trim() || "STEM image",
    altText: input.shortAlt,
    longDescription: input.summary,
    key:
      input.includeKey && !circuitKey && input.data.nodes.length
        ? flowchartKey(input.data).entries
        : undefined,
    keyLines: input.includeKey && circuitKey?.length ? circuitKey : undefined,
    keyIntro: CIRCUIT_KEY_INTRO,
    source: input.source,
  });
}

/**
 * Media type for .brf downloads (pass to `downloadTextFile`). BRF is plain ASCII, so it opens on
 * embossers, notetakers and braille apps.
 */
export const BRF_MIME = "text/plain;charset=us-ascii";

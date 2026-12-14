// A circuit's braille file carries the key of the tactile graphic the backend drew, not a
// numbered flowchart key of the circuit's projection.
import { describe, expect, it } from "vitest";
import type { FlowchartData } from "../types/types";
import halfAdder from "../components/access-reps/circuit/fixtures/half-adder.json";
import { stemImageBraille } from "./stemImage";
import { buildBrailleDocument } from "./document";
import { translateUeb } from "./ueb";

const half = halfAdder as unknown as FlowchartData;
const text = (pages: string[][]) => pages.flat().join(" ");

describe("circuit braille key", () => {
  it("uses the circuit's key lines", () => {
    const doc = stemImageBraille({ title: "Half adder", data: half, includeKey: true });
    const all = text(doc.pages);
    expect(all).toContain(translateUeb("Tactile graphic key").braille);
    expect(all).toContain(translateUeb("Input A").braille);
    expect(all).toContain(translateUeb("S = A XOR B").braille);
    // The flowchart key's intro would talk about numbered shapes.
    expect(all).not.toContain(translateUeb("Numbers inside shapes are steps.").braille);
  });

  it("has no key for an older circuit save without key lines", () => {
    const old = JSON.parse(JSON.stringify(half));
    delete old.circuit.tactile.key;
    const doc = stemImageBraille({ title: "Half adder", data: old, includeKey: true });
    expect(text(doc.pages)).not.toContain(translateUeb("Tactile graphic key").braille);
  });

  it("leaves flowcharts on their numbered key", () => {
    const doc = buildBrailleDocument({
      title: "Key",
      key: [{ kind: "node", print: "1", braille: "⠼⠁", label: "Start" }],
      keyLines: ["ignored when a key is given"],
    });
    const all = text(doc.pages);
    expect(all).toContain(translateUeb("Numbers inside shapes are steps.").braille);
    expect(all).not.toContain(translateUeb("ignored when a key is given").braille);
  });
});

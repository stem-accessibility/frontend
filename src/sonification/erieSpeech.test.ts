// Runs the real Erie compiler (not a mock) to pin what Erie says around the notes. The written
// description (describe.ts) starts with "A voice first reads the title and explains how the sound
// works", and the player's time limit is based on the length of this speech. If an Erie update
// changes what it says, this test fails, and both should be checked.
import { describe, expect, it, vi } from "vitest";

// In node, "erie-web" resolves to its CommonJS entry; the browser build uses its ES module entry.
vi.mock("erie-web", async () => await import("erie-web/main.js"));

import { estimateSeconds, prepareSonification } from "./erieClient";

const dataset = { name: "Monthly sales", columns: ["v"], rows: [{ v: 1 }, { v: 3 }, { v: 2 }] };
const config = { preset: "line" as const, valueColumn: "v" };

describe("what Erie says and plays", () => {
  it("speaks an introduction (title, mappings) before the notes, then 'Finished.'", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const { steps } = await prepareSonification(dataset, config);
    const speech = steps.map((s) => ("speech" in s ? s.speech.trim() : "<tones>"));

    // How to stop is on the page (the player's hint), not spoken before every play.
    expect(speech[0]).toBe("Monthly sales.");
    expect(speech[1]).toBe("This stream has the following sound mappings.");
    const start = speech.indexOf("Start playing.");
    expect(start).toBeGreaterThan(1);
    // The data's notes come right after "Start playing.", and "Finished." ends it.
    expect(steps[start + 1]).toMatchObject({ toneSeconds: expect.any(Number) });
    expect(speech[speech.length - 1]).toBe("Finished.");
  });

  it("names the time mapping in words, and the pitch range by the data's own ends", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const { steps } = await prepareSonification(dataset, config);
    const said = steps.map((s) => ("speech" in s ? s.speech : "")).join(" ").replace(/\s+/g, " ");
    expect(said).toContain("The row order is mapped to time.");
    // Each mapping is said once (the spec used to have a description saying the same).
    expect(said.match(/mapped to time/g)).toHaveLength(1);
    expect(said.match(/mapped to pitch/g)).toHaveLength(1);
    expect(said).not.toMatch(/press the X key/);
    expect(said).not.toMatch(/__|undefined|null/);
    // The data runs from 1 to 3, and those are the values Erie announces with the lowest and
    // highest tones (the scale used to be padded, so it said 0.9 and 3.1).
    expect(said).toMatch(/minimum value 1 is mapped to/);
    expect(said).toMatch(/maximum value 3 is mapped to/);
  });

  it("names a real time column, and picks another name if the data has a 'row order' column", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const timed = await prepareSonification(
      { name: "Sales", columns: ["year", "v"], rows: [{ year: 2020, v: 1 }, { year: 2021, v: 2 }] },
      { preset: "line", valueColumn: "v", timeColumn: "year" }
    );
    const saidTimed = timed.steps.map((s) => ("speech" in s ? s.speech : "")).join(" ").replace(/\s+/g, " ");
    expect(saidTimed).toContain("The year is mapped to time.");

    const clash = await prepareSonification(
      { name: "Sales", columns: ["row order", "v"], rows: [{ "row order": "b", v: 1 }, { "row order": "a", v: 2 }] },
      config
    );
    const saidClash = clash.steps.map((s) => ("speech" in s ? s.speech : "")).join(" ").replace(/\s+/g, " ");
    expect(saidClash).toContain("The row order 2 is mapped to time.");
  });

  it("estimates a length that includes the speech, not only the 5 seconds of notes", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const short = await prepareSonification(dataset, config);
    const long = await prepareSonification({ ...dataset, name: "A much longer title ".repeat(30) }, config);
    expect(estimateSeconds(short.steps)).toBeGreaterThan(10);
    expect(estimateSeconds(long.steps)).toBeGreaterThan(estimateSeconds(short.steps) + 30);
  });
});

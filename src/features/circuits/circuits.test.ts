import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../../lib/api", async () => {
  const actual = await vi.importActual<typeof import("../../lib/api")>("../../lib/api");
  return { ApiError: actual.ApiError, apiFetch: vi.fn(), apiUpload: vi.fn(), publicFetch: vi.fn() };
});

import { ApiError, apiFetch, apiUpload, publicFetch } from "../../lib/api";
import {
  circuitOf,
  modelDisplayName,
  circuitProblems,
  editCircuitInWords,
  getCircuitOptions,
  JOB_TOO_LONG,
  isStopped,
  pollJob,
  previewCircuit,
  readCircuit,
} from "./circuits";
import type { Netlist } from "./circuit";

const netlist: Netlist = {
  is_logic_circuit: true,
  title: "Half adder",
  inputs: ["A", "B"],
  gates: [
    { id: "G1", type: "XOR", inputs: ["A", "B"] },
    { id: "G2", type: "AND", inputs: ["A", "B"] },
  ],
  outputs: [
    { name: "S", source: "G1" },
    { name: "C", source: "G2" },
  ],
  source_style: "printed",
  confidence: 1,
  notes: [],
};

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
  vi.mocked(apiUpload).mockReset();
  vi.mocked(publicFetch).mockReset();
});

describe("circuit options", () => {
  it("passes the server's answer through", async () => {
    vi.mocked(publicFetch).mockResolvedValue({ available: true, model: "m", render: false, types: [], max_image_bytes: 1 });
    await expect(getCircuitOptions()).resolves.toMatchObject({ available: true });
    expect(vi.mocked(publicFetch).mock.calls[0][0]).toBe("/circuits/options");
  });

  it("rejects an answer that is not circuit options, so the page hides circuits", async () => {
    vi.mocked(publicFetch).mockResolvedValue({ local: true });
    await expect(getCircuitOptions()).rejects.toThrow();
  });
});

describe("jobs", () => {
  it("polls until done and returns the result", async () => {
    vi.mocked(apiFetch)
      .mockResolvedValueOnce({ status: "running", result: null, error: null })
      .mockResolvedValueOnce({ status: "done", result: { ok: 1 }, error: null });
    await expect(pollJob(7, { intervalMs: 1 })).resolves.toEqual({ ok: 1 });
    expect(vi.mocked(apiFetch).mock.calls.map((c) => c[0])).toEqual(["/jobs/7", "/jobs/7"]);
  });

  it("rejects with the job's own message", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ status: "failed", result: null, error: "Not a circuit." });
    await expect(pollJob(7, { intervalMs: 1 })).rejects.toThrow("Not a circuit.");
  });

  it("gives up after its time limit with a plain message", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ status: "running", result: null, error: null });
    await expect(pollJob(7, { intervalMs: 1, limitMs: 5 })).rejects.toThrow(JOB_TOO_LONG);
  });

  it("stops at once when its signal aborts, even mid-wait", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ status: "running", result: null, error: null });
    const stop = new AbortController();
    const polling = pollJob(7, { intervalMs: 60_000, signal: stop.signal });
    await new Promise((r) => setTimeout(r, 0));
    stop.abort();
    await expect(polling).rejects.toSatisfy(isStopped);
    expect(vi.mocked(apiFetch).mock.calls[0][1]).toEqual({ signal: stop.signal });
  });

  it("reads an image through process-circuit", async () => {
    vi.mocked(apiUpload).mockResolvedValue({ job_id: 3 });
    vi.mocked(apiFetch).mockResolvedValue({ status: "done", result: { title: "Half adder" }, error: null });
    const file = new File([new Uint8Array([1])], "c.png", { type: "image/png" });
    await expect(readCircuit(file)).resolves.toMatchObject({ title: "Half adder" });
    expect(vi.mocked(apiUpload).mock.calls[0][0]).toBe("/jobs/process-circuit");
  });

  it("sends a change in words with the unsaved netlist", async () => {
    vi.mocked(apiFetch)
      .mockResolvedValueOnce({ job_id: 9 })
      .mockResolvedValueOnce({ status: "done", result: { title: "x" }, error: null });
    await editCircuitInWords("f 1", "add an enable", netlist);
    const [path, init] = vi.mocked(apiFetch).mock.calls[0];
    expect(path).toBe("/flowcharts/f%201/circuit/edit");
    expect((init as { json: unknown }).json).toEqual({ instruction: "add an enable", netlist });
  });

  it("previews only the netlist", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ json_data: { nodes: [], edges: [] } });
    await previewCircuit(netlist, "abc");
    const init = vi.mocked(apiFetch).mock.calls[0][1] as { json: unknown };
    expect(init.json).toEqual({ json_data: { circuit: { netlist } }, flowchart_id: "abc" });
  });
});

describe("helpers", () => {
  it("lists the problems a refused save came back with", () => {
    const e = new ApiError(400, "400 Bad Request: x", { error: "x", problems: ["G1: unknown input NOPE."] });
    expect(circuitProblems(e)).toEqual(["G1: unknown input NOPE."]);
    expect(circuitProblems(new ApiError(500, "500: boom", { error: "boom" }))).toEqual(["boom"]);
    expect(circuitProblems(new Error("offline"))).toEqual(["offline"]);
  });

  it("finds the circuit only in a circuit's json_data", () => {
    expect(circuitOf({ nodes: [], edges: [] })).toBeNull();
    expect(circuitOf(null)).toBeNull();
  });
});

describe("modelDisplayName", () => {
  it("names the model the way people say it", () => {
    expect(modelDisplayName("anthropic/claude-haiku-5.5")).toBe("Anthropic’s Claude Haiku 5.5");
    expect(modelDisplayName("google/gemini-2.5-flash")).toBe("Google’s Gemini 2.5 Flash");
    expect(modelDisplayName("someone/new-model")).toBe("someone’s New Model");
    expect(modelDisplayName(null)).toBe("an AI model");
  });
});

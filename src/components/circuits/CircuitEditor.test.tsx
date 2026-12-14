// @vitest-environment jsdom
// The circuit editor: change a circuit in words or as a netlist, keep the person's own text,
// and save the netlist for the server to rebuild.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { FlowchartData } from "../../types/types";
import type { Netlist } from "../../types/circuit";
import halfAdder from "../access-reps/circuit/fixtures/half-adder.json";
import { circuitOf, descriptionMarkdown } from "../../lib/circuitData";

vi.mock("../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));
vi.mock("../../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));
vi.mock("../../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/api")>()),
  apiFetch: vi.fn(),
}));
vi.mock("../../services/circuits", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/circuits")>()),
  editCircuitInWords: vi.fn(),
  previewCircuit: vi.fn(),
}));

import { ApiError, apiFetch } from "../../lib/api";
import { editCircuitInWords, previewCircuit } from "../../services/circuits";
import CircuitEditor, { type CircuitRecord } from "./CircuitEditor";

const json = halfAdder as unknown as FlowchartData;
// Saved with the text the circuit came with, so nothing counts as the person's own yet.
const record: CircuitRecord = {
  flowchart_id: "fc-1",
  json_data: json,
  summary: descriptionMarkdown(circuitOf(json)!.description),
  short_alt: "Half adder: XOR and AND gates.",
  title: "Half adder",
  has_image: false,
  sharing: "private",
};

/** The same circuit with G2 turned into an OR gate, as the server would send it back. */
function withOrGate(): FlowchartData {
  const next = JSON.parse(JSON.stringify(json));
  next.circuit.netlist.gates[1].type = "OR";
  next.circuit.logic.expressions[1].text = "A OR B";
  return next;
}

function renderEditor(saved: CircuitRecord = record) {
  return render(
    <MemoryRouter>
      <CircuitEditor record={saved} />
    </MemoryRouter>
  );
}

const isOff = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-disabled") === "true";

const changed = {
  json_data: withOrGate() as never,
  title: "Half adder",
  short_alt: "Two gates: XOR and OR.",
  summary: "## Purpose\nNot quite an adder.",
  long_description_sections: {},
  warnings: [],
};

beforeEach(() => {
  vi.mocked(apiFetch).mockImplementation(async (path: string) => {
    if (path === "/get/fc-1") return { json_data: withOrGate() };
    return {};
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("CircuitEditor", () => {
  it("shows what was read, and there is nothing to save yet", () => {
    renderEditor();
    expect(screen.getByRole("heading", { level: 1, name: "Circuit editor" })).toBeTruthy();
    expect(screen.getByText("What we read")).toBeTruthy();
    expect(isOff("Saved")).toBe(true);
  });

  it("changes the circuit in words and takes the new description when the text was not edited", async () => {
    vi.mocked(editCircuitInWords).mockResolvedValue({
      json_data: withOrGate() as never,
      title: "Half adder",
      short_alt: "Two gates: XOR and OR.",
      summary: "## Purpose\nNot quite an adder.",
      long_description_sections: {},
      warnings: [],
    });
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText("What should change?"), "G2 is an OR gate");
    await user.click(screen.getByRole("button", { name: "Make the change" }));

    await screen.findByText(/Changed: “G2 is an OR gate”/);
    const [id, words, netlist] = vi.mocked(editCircuitInWords).mock.calls[0];
    expect([id, words]).toEqual(["fc-1", "G2 is an OR gate"]);
    expect(netlist?.gates[1].type).toBe("AND");
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("Two gates: XOR and OR.");
    expect((screen.getByLabelText("Netlist") as HTMLTextAreaElement).value).toContain('"OR"');
    expect(isOff("Save changes")).toBe(false);
  });

  it("keeps the person's own alt text after a change until they choose the new one", async () => {
    vi.mocked(editCircuitInWords).mockResolvedValue({
      json_data: withOrGate() as never,
      title: "Half adder",
      short_alt: "Two gates: XOR and OR.",
      summary: "## Purpose\nNot quite an adder.",
      long_description_sections: {},
      warnings: [],
    });
    const user = userEvent.setup();
    renderEditor();
    const alt = screen.getByLabelText("Alt text") as HTMLTextAreaElement;
    await user.clear(alt);
    await user.type(alt, "My alt text.");
    await user.type(screen.getByLabelText("What should change?"), "G2 is an OR gate");
    await user.click(screen.getByRole("button", { name: "Make the change" }));

    await screen.findByRole("button", { name: "Use the new text" });
    expect(alt.value).toBe("My alt text.");
    await user.click(screen.getByRole("button", { name: "Use the new text" }));
    expect(alt.value).toBe("Two gates: XOR and OR.");
  });

  it("explains a netlist that is not JSON, and the server's problems with one that is", async () => {
    vi.mocked(previewCircuit).mockRejectedValue(
      new ApiError(400, "400 Bad Request", { error: "x", problems: ["G9 is used but never defined"] })
    );
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByText("Show the netlist (JSON)"));
    const box = screen.getByLabelText("Netlist") as HTMLTextAreaElement;
    await user.clear(box);
    await user.type(box, "not json");
    await user.click(screen.getByRole("button", { name: "Check and preview" }));
    expect(screen.getByRole("alert").textContent).toMatch(/isn't valid JSON/);

    await user.clear(box);
    await user.type(box, "{{}");
    await user.click(screen.getByRole("button", { name: "Check and preview" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/G9 is used but never defined/));
  });

  it("saves the netlist and text, then shows the server's rebuilt circuit", async () => {
    vi.mocked(previewCircuit).mockResolvedValue(withOrGate());
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByText("Show the netlist (JSON)"));
    const box = screen.getByLabelText("Netlist") as HTMLTextAreaElement;
    await user.type(box, " ");
    await user.click(screen.getByRole("button", { name: "Check and preview" }));
    await screen.findByText(/now shows your netlist/);

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await screen.findByText("Saved.");
    const put = vi.mocked(apiFetch).mock.calls.find(([p]) => p === "/flowcharts/fc-1")!;
    const body = put[1] as {
      method: string;
      json: { json_data: { circuit: { netlist: Netlist } }; summary: string; title: string };
    };
    expect(body.method).toBe("PUT");
    expect(Object.keys(body.json.json_data.circuit).sort()).toEqual(["description", "meta", "netlist"]);
    expect(body.json.json_data.circuit.netlist.gates[1].type).toBe("OR");
    expect(body.json.summary).toBe(record.summary);
    expect(body.json.title).toBe("Half adder");
  });

  it("lists why a save was refused", async () => {
    vi.mocked(apiFetch).mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === "/flowcharts/fc-1" && init?.method === "PUT") {
        throw new ApiError(400, "400 Bad Request", { error: "x", problems: ["Output S has no source"] });
      }
      return {};
    });
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText("Name"), "!");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Output S has no source")).toBeTruthy();
  });

  it("counts alt text saved on an earlier visit as the person's own", async () => {
    vi.mocked(editCircuitInWords).mockResolvedValue(changed);
    const user = userEvent.setup();
    renderEditor({ ...record, short_alt: "My alt text, written last week." });
    await user.type(screen.getByLabelText("What should change?"), "G2 is an OR gate");
    await user.click(screen.getByRole("button", { name: "Make the change" }));

    await screen.findByRole("button", { name: "Use the new text" });
    expect((screen.getByLabelText("Alt text") as HTMLTextAreaElement).value).toBe("My alt text, written last week.");
  });

  it("changes the netlist as it is in the box, unchecked edits included", async () => {
    vi.mocked(editCircuitInWords).mockResolvedValue(changed);
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByText("Show the netlist (JSON)"));
    const box = screen.getByLabelText("Netlist") as HTMLTextAreaElement;
    const edited = JSON.parse(box.value);
    edited.title = "Edited by hand";
    await user.clear(box);
    await user.click(box);
    await user.paste(JSON.stringify(edited));
    await user.type(screen.getByLabelText("What should change?"), "G2 is an OR gate");
    await user.click(screen.getByRole("button", { name: "Make the change" }));

    await screen.findByText(/Changed: “G2 is an OR gate”/);
    expect(vi.mocked(editCircuitInWords).mock.calls[0][2]?.title).toBe("Edited by hand");
  });

  it("runs one of save, change and check at a time, keeping focus on the button", async () => {
    let finish: (v: typeof changed) => void = () => undefined;
    vi.mocked(editCircuitInWords).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText("Name"), "!");
    await user.type(screen.getByLabelText("What should change?"), "G2 is an OR gate");
    const make = screen.getByRole("button", { name: "Make the change" });
    await user.click(make);

    expect(isOff("Changing…")).toBe(true);
    expect(document.activeElement).toBe(make); // still focusable while it works
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(vi.mocked(apiFetch).mock.calls.some(([p]) => p === "/flowcharts/fc-1")).toBe(false);

    finish(changed);
    await screen.findByText(/Changed: “G2 is an OR gate”/);
    expect(isOff("Save changes")).toBe(false);
  });

  it("says the description may be out of date after a hand edit of the netlist", async () => {
    vi.mocked(previewCircuit).mockResolvedValue(withOrGate());
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByText("Show the netlist (JSON)"));
    await user.type(screen.getByLabelText("Netlist"), " ");
    await user.click(screen.getByRole("button", { name: "Check and preview" }));
    expect(await screen.findByText(/may still describe the old circuit/)).toBeTruthy();

    await user.type(screen.getByLabelText("Alt text"), " Now with an OR gate.");
    expect(screen.queryByText(/may still describe the old circuit/)).toBeNull();
  });
});

// @vitest-environment jsdom
// The download button keeps its name and is never disabled. If the math is not converted yet,
// a click says so once in the status line and downloads when it is ready.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../braille/stemImage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../braille/stemImage")>()),
  nemethForMath: vi.fn(),
}));
vi.mock("../exports/export-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../exports/export-utils")>()),
  downloadTextFile: vi.fn(),
}));

import { nemethForMath } from "../../braille/stemImage";
import { downloadTextFile } from "../exports/export-utils";
import BrailleView from "./BrailleView";

const data = { nodes: [], edges: [] };
const props = { data, title: "Circle", summary: "The area is $x^2$.", includeKey: false };

// The math engine, held until a test lets it finish.
let finish: (map: Map<string, string | null>) => void;
beforeEach(() => {
  const pending = new Promise<Map<string, string | null>>((resolve) => {
    finish = resolve;
  });
  vi.mocked(nemethForMath).mockReturnValue(pending);
});

afterEach(() => {
  cleanup();
  vi.mocked(nemethForMath).mockReset();
  vi.mocked(downloadTextFile).mockReset();
});

const button = () => screen.getByRole("button", { name: "Download braille file (.brf)" });

describe("BrailleView download", () => {
  it("keeps the button available and named the same while the math is converted, and says nothing on load", () => {
    render(<BrailleView {...props} />);
    expect(button().hasAttribute("disabled")).toBe(false);
    expect(button().getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("on a click before the math is ready, says it is preparing, then downloads with the Nemeth", async () => {
    const user = userEvent.setup();
    render(<BrailleView {...props} />);
    await user.click(button());
    expect(screen.getByRole("status").textContent).toBe(
      "Preparing the math. The download will start when it is ready."
    );
    expect(downloadTextFile).not.toHaveBeenCalled();

    await act(async () => finish(new Map([["x^2", "⠭⠘⠆"]])));
    expect(downloadTextFile).toHaveBeenCalledTimes(1);
    expect(vi.mocked(downloadTextFile).mock.calls[0][1]).toMatch(/_%/); // Nemeth switch, not LaTeX
    expect(screen.getByRole("status").textContent).toMatch(/^Downloaded circle\.brf, 1 braille page\.$/);
    expect(button()).toBeTruthy(); // same name throughout
  });

  it("downloads once when clicked again while waiting", async () => {
    const user = userEvent.setup();
    render(<BrailleView {...props} />);
    await user.click(button());
    await user.click(button());
    await act(async () => finish(new Map([["x^2", "⠭⠘⠆"]])));
    expect(downloadTextFile).toHaveBeenCalledTimes(1);
  });

  it("downloads at once when the math is already converted", async () => {
    const user = userEvent.setup();
    render(<BrailleView {...props} />);
    await act(async () => finish(new Map([["x^2", "⠭⠘⠆"]])));
    await user.click(button());
    expect(downloadTextFile).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toMatch(/^Downloaded/);
  });

  it("says so when some math could not be converted", async () => {
    const user = userEvent.setup();
    render(<BrailleView {...props} />);
    await user.click(button());
    await act(async () => finish(new Map([["x^2", null]])));
    expect(screen.getByRole("status").textContent).toBe(
      "Downloaded circle.brf, 1 braille page. Some math could not be converted and is written as LaTeX."
    );
  });

  it("marks the preview busy until the math is converted", async () => {
    const { container } = render(<BrailleView {...props} />);
    const preview = container.querySelector("details")!;
    expect(preview.getAttribute("aria-busy")).toBe("true");
    await act(async () => finish(new Map([["x^2", "⠭⠘⠆"]])));
    expect(preview.getAttribute("aria-busy")).toBeNull();
    // The status line is not inside the busy element.
    expect(preview.contains(screen.getByRole("status"))).toBe(false);
  });
});

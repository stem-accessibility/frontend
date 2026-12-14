// @vitest-environment jsdom
// The player announces its state once: the button label stays "Play sonification", "Playing…"
// is a polite status for as long as the sound plays, and failures are alerts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../sonification/erieClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../sonification/erieClient")>()),
  prepareSonification: vi.fn(),
  stopSonification: vi.fn(),
}));
vi.mock("erie-web", () => ({}));

import { prepareSonification, stopSonification } from "../../sonification/erieClient";
import { playbackLimitMs, SonificationPlayer } from "./SonificationPlayer";

// The tests set what "playing" does; prepareSonification wraps it as Erie's compiled sequence.
const play = vi.fn<() => Promise<void>>();

const dataset = { columns: ["v"], rows: [{ v: 1 }, { v: 3 }] };
const config = { preset: "line" as const, valueColumn: "v" };

beforeEach(() => {
  vi.mocked(prepareSonification).mockImplementation(async () => ({ steps: [], play }));
});

afterEach(() => {
  cleanup();
  play.mockReset();
  vi.mocked(prepareSonification).mockReset();
  vi.mocked(stopSonification).mockReset();
});

describe("SonificationPlayer", () => {
  it("says 'Playing…' once, until playback ends, and keeps focus on the button", async () => {
    let finish!: () => void;
    play.mockReturnValue(new Promise<void>((r) => (finish = r)));
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} />);

    const button = screen.getByRole("button", { name: "Play sonification" });
    await user.click(button);
    expect(screen.getByRole("status").textContent).toBe("Playing…");
    expect(button.textContent).toBe("Play sonification");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(button);

    await user.click(button); // ignored while playing
    expect(play).toHaveBeenCalledTimes(1);

    finish();
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
    expect(button.getAttribute("aria-disabled")).toBeNull();
  });

  it("puts a playback failure in an alert", async () => {
    play.mockRejectedValue(new Error("no audio"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} />);

    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    expect(await screen.findByText("Error: Something went wrong while playing audio.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Error: Something went wrong while playing audio.");
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("shows the written description", () => {
    render(<SonificationPlayer dataset={dataset} config={config} />);
    expect(screen.getByRole("heading", { name: "What you will hear" })).toBeTruthy();
    expect(screen.getByText(/Then you will hear 2 short notes/)).toBeTruthy();
  });

  it("tells Tab users how to stop it: the hint describes the button", () => {
    render(<SonificationPlayer dataset={dataset} config={config} />);
    const button = screen.getByRole("button", { name: "Play sonification" });
    const hint = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toMatch(/Stop button, press\s+Escape, or move to another control/);
  });

  it("is usable again after X, even when playback never settles (speech that failed)", async () => {
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} />);
    const button = screen.getByRole("button", { name: "Play sonification" });
    await user.click(button);
    expect(button.getAttribute("aria-disabled")).toBe("true");

    fireEvent.keyPress(button, { key: "x", code: "KeyX", charCode: 120 });
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Stopped."));
    expect(button.getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("");

    play.mockResolvedValue(undefined);
    await user.click(button); // and it plays again
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("stops waiting after its time limit, stops the sound and says so", async () => {
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} playbackLimitMs={50} />);
    const button = screen.getByRole("button", { name: "Play sonification" });
    await user.click(button);
    await vi.waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/ran much longer than expected/));
    expect(screen.getByRole("alert").textContent).not.toMatch(/browser/);
    expect(stopSonification).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("");
    expect(button.getAttribute("aria-disabled")).toBeNull();
  });

  it("has a Stop button that stops the sound and the wait", async () => {
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} />);
    const stop = screen.getByRole("button", { name: "Stop sonification" });
    expect(stop.getAttribute("aria-disabled")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    expect(stop.getAttribute("aria-disabled")).toBeNull();
    await user.click(stop);
    expect(stopSonification).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Stopped."));
    expect(stop.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(stop);
  });

  it("does not stop when x is typed in a text field elsewhere, and keeps it from Erie", async () => {
    // Erie adds its own window listener for "x" when it starts playing.
    const erieHeardX = vi.fn();
    play.mockImplementation(() => {
      window.addEventListener("keypress", (e) => e.key === "x" && erieHeardX());
      return new Promise<void>(() => {});
    });
    const user = userEvent.setup();
    render(
      <>
        <label>
          Notes <input />
        </label>
        <SonificationPlayer dataset={dataset} config={config} />
      </>
    );
    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    // The key event comes from the text field without focus moving there (moving focus out of
    // the player stops playback, tested below).
    const notes = screen.getByRole("textbox", { name: "Notes" });
    fireEvent.keyPress(notes, { key: "x", code: "KeyX", charCode: 120 });
    fireEvent.keyPress(notes, { key: "x", code: "KeyX", charCode: 120 });

    expect(erieHeardX).not.toHaveBeenCalled();
    expect(stopSonification).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Playing…");
  });

  it("stops on Escape", async () => {
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} />);
    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    await user.keyboard("{Escape}");
    expect(stopSonification).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Stopped."));
  });

  it("stops when focus moves to a control outside the player, but not to Stop or to plain text", async () => {
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    render(
      <>
        <p>Some text</p>
        <SonificationPlayer dataset={dataset} config={config} />
        <a href="#next">Next section</a>
      </>
    );
    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    await user.tab(); // to Stop, inside the player
    await user.click(screen.getByText("Some text")); // focus goes to no control
    expect(stopSonification).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Playing…");

    screen.getByRole("button", { name: "Stop sonification" }).focus();
    await user.tab(); // to the link after the player
    expect(stopSonification).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Stopped."));
  });

  it("stops the sound when it is removed from the page while playing", async () => {
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    const { unmount } = render(<SonificationPlayer dataset={dataset} config={config} />);
    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    unmount();
    expect(stopSonification).toHaveBeenCalledTimes(1);
  });

  it("does not start the sound when Stop is pressed while it is still being prepared", async () => {
    let ready: (p: { steps: never[]; play: typeof play }) => void = () => {};
    vi.mocked(prepareSonification).mockImplementation(
      () => new Promise((resolve) => (ready = resolve))
    );
    play.mockReturnValue(new Promise<void>(() => {}));
    const user = userEvent.setup();
    render(<SonificationPlayer dataset={dataset} config={config} />);
    await user.click(screen.getByRole("button", { name: "Play sonification" }));
    await user.click(screen.getByRole("button", { name: "Stop sonification" }));
    await act(async () => ready({ steps: [], play }));

    expect(play).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Stopped.");
    expect(screen.getByRole("button", { name: "Play sonification" }).getAttribute("aria-disabled")).toBeNull();
  });

  it("waits longer when Erie has more to say", async () => {
    expect(playbackLimitMs(5)).toBe(30_000);
    expect(playbackLimitMs(60)).toBe(135_000);
  });
});

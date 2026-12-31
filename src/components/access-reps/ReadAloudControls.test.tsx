// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import ReadAloudControls from "./ReadAloudControls";

class MockUtterance {
  text: string;
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

describe("ReadAloudControls", () => {
  const speak = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();
  const cancel = vi.fn();

  beforeEach(() => {
    speak.mockReset();
    pause.mockReset();
    resume.mockReset();
    cancel.mockReset();
    vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { speak, pause, resume, cancel },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("reads, pauses, resumes, stops, and has no axe violations", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ReadAloudControls text="## Overview\n\nA **binary tree** with three nodes." label="long description" />
    );

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);

    await user.selectOptions(screen.getByLabelText(/speed/i), "1.25");
    await user.click(screen.getByRole("button", { name: /read long description aloud/i }));

    expect(speak).toHaveBeenCalledTimes(1);
    const utt = speak.mock.calls[0][0] as MockUtterance;
    expect(utt.text).toContain("binary tree");
    expect(utt.text).not.toContain("**");
    expect(utt.rate).toBe(1.25);

    await user.click(screen.getByRole("button", { name: /pause reading/i }));
    expect(pause).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /resume reading/i }));
    expect(resume).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /stop reading/i }));
    expect(cancel).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /read long description aloud/i })).toBeTruthy();
  });
});

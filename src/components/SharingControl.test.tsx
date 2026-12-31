// @vitest-environment jsdom
// Before anything is shared, "Copy link" cannot work. It stays reachable by keyboard and says why.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import SharingControl from "./SharingControl";

afterEach(cleanup);

function renderControl(props: Partial<React.ComponentProps<typeof SharingControl>> = {}) {
  return render(
    <SharingControl sharing="private" imagePublic={false} hasImage={false} onSave={vi.fn()} alwaysShowCopy {...props} />
  );
}

describe("SharingControl, copy button with nothing shared yet", () => {
  it("is aria-disabled (not disabled), so the keyboard can reach it, and a visible reason describes it", async () => {
    renderControl();
    const copy = screen.getByRole("button", { name: "Copy link" });
    expect(copy.getAttribute("aria-disabled")).toBe("true");
    expect(copy.hasAttribute("disabled")).toBe(false);
    const reason = document.getElementById(copy.getAttribute("aria-describedby")!)!;
    expect(reason.textContent).toBe("Not available yet: save, and choose Visibility.");

    const user = userEvent.setup();
    await user.tab(); // the Visibility menu
    await user.tab(); // then the copy button
    expect(document.activeElement).toBe(copy);
  });

  it("does nothing when pressed and announces nothing", async () => {
    const onSave = vi.fn();
    renderControl({ onSave });
    await userEvent.setup().click(screen.getByRole("button", { name: "Copy link" }));
    expect(onSave).not.toHaveBeenCalled();
    // The page keeps one empty status region for messages; pressing the button must not put anything in it.
    expect(screen.getByRole("status").textContent).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("has no axe violations", async () => {
    const { container } = renderControl();
    expect((await axe.run(container)).violations).toEqual([]);
  });
});

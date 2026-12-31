// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";
import Footer from "./Footer";

afterEach(cleanup);

describe("Footer", () => {
  it("keeps the links on one line and the licence credits folded until asked for", async () => {
    const { container } = render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>
    );
    expect(screen.getAllByRole("link").slice(0, 3).map((l) => l.textContent)).toEqual(["Resources", "Privacy", "Terms"]);
    const credits = container.querySelector("details.site-footer__credits") as HTMLDetailsElement;
    expect(credits.open).toBe(false);
    expect(credits.querySelector("summary")?.textContent).toBe("Credits and licenses");
    // The notices are still there, in the page, for anyone who opens it (and for screen readers' find).
    expect(credits.textContent).toMatch(/MIT license/);
    expect(credits.textContent).toMatch(/BSD 3-Clause license/);
    expect(credits.textContent).toMatch(/Apache 2.0 license/);
    await userEvent.setup().click(screen.getByText("Credits and licenses"));
    expect(credits.open).toBe(true);
    const result = await axe.run(container);
    expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

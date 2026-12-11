// @vitest-environment jsdom
// The try-it page must not tell guests their image is public: it is reachable by link, not listed in Browse.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, isLoading: false }) }));
vi.mock("./DiagramEditorPage", () => ({ default: () => <p>editor</p> }));

import TryPage from "./TryPage";

afterEach(cleanup);

describe("TryPage", () => {
  it("says the image is reachable by its link and not listed in Browse, and never that it is public", () => {
    const { container } = render(<MemoryRouter><TryPage /></MemoryRouter>);
    const text = container.textContent ?? "";
    expect(text).toMatch(/anyone with its link can see it/i);
    expect(text).toMatch(/not listed in Browse/i);
    expect(text).not.toMatch(/is public/i);
    expect(screen.getByRole("link", { name: /create an account/i })).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = render(<MemoryRouter><TryPage /></MemoryRouter>);
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});

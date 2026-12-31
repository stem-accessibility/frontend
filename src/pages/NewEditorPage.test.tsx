// @vitest-environment jsdom
// Signed out, the new-image editor keeps one image for this browser, shared by link: it must not call it public.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, isLoading: false }) }));
vi.mock("./DiagramEditorPage", () => ({ default: () => <p>editor</p> }));

import NewEditorPage from "./NewEditorPage";

afterEach(cleanup);

describe("NewEditorPage signed out", () => {
  it("says the figure is kept in this browser and shared by link, and never that it is public", () => {
    const { container } = render(<MemoryRouter><NewEditorPage /></MemoryRouter>);
    const text = container.textContent ?? "";
    expect(text).toMatch(/kept in this browser and shared by link/i);
    expect(text).not.toMatch(/is public/i);
    expect(screen.getByRole("link", { name: /create an account/i })).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = render(<MemoryRouter><NewEditorPage /></MemoryRouter>);
    expect((await axe.run(container)).violations).toEqual([]);
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";
import Header from "./Header";

let authState: { user: { email: string } | null; isLoading: boolean; signOut: () => Promise<void> };

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => authState,
}));

describe("Header", () => {
  beforeEach(() => {
    authState = { user: null, isLoading: false, signOut: vi.fn().mockResolvedValue(undefined) };
  });

  afterEach(() => {
    cleanup();
  });

  it("shows a Settings link to /account when signed in, marks it current on /account, and has no axe violations", async () => {
    authState.user = { email: "student@example.edu" };
    const { container } = render(
      <MemoryRouter initialEntries={["/account"]}>
        <Header />
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: "Settings" });
    expect(link.getAttribute("href")).toBe("/account");
    expect(link.getAttribute("aria-current")).toBe("page");
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it("does not show the Settings link when signed out", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Header />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";

const signInWithOAuth = vi.fn();
vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      signInWithOAuth: (...a: unknown[]) => signInWithOAuth(...a),
      signInWithPassword: vi.fn(),
    },
  },
  DEV_AUTH: false,
}));

import AuthPage from "./AuthPage";

const show = (url = "/login") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <AuthPage />
    </MemoryRouter>
  );

beforeEach(() => signInWithOAuth.mockReset());
afterEach(cleanup);

describe("Continue with Google", () => {
  it("starts Google sign-in and comes back to /login with the page the person wanted", async () => {
    signInWithOAuth.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    show("/login?next=%2Fdecks%2F7");
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/login?next=%2Fdecks%2F7` },
    });
  });

  it("never sends the person to another site, whatever next says", async () => {
    signInWithOAuth.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    show("/login?next=%2F%2Fevil.example");
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    const back = signInWithOAuth.mock.calls[0][0].options.redirectTo as string;
    expect(back).toBe(`${window.location.origin}/login?next=%2Fdashboard`);
  });

  it("says so, and frees the button, when it cannot start", async () => {
    signInWithOAuth.mockResolvedValue({ error: { message: "Unsupported provider: provider is not enabled" } });
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Unsupported provider: provider is not enabled");
    await waitFor(() => expect((screen.getByRole("button", { name: "Continue with Google" }) as HTMLButtonElement).disabled).toBe(false));
  });

  it("is offered to log in and to sign up, but not on the password reset tab", async () => {
    const user = userEvent.setup();
    show();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Sign up" }));
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Forgot" }));
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
  });

  it("has no axe violations", async () => {
    const { container } = show();
    const result = await axe.run(container);
    expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

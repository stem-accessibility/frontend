// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";
import DiagramQaPanel from "./DiagramQaPanel";

const mockUseOptionalAuth = vi.fn();
vi.mock("../../auth/AuthProvider", () => ({
  useOptionalAuth: () => mockUseOptionalAuth(),
}));

const mockApiFetch = vi.fn();
vi.mock("../../lib/api", () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

describe("DiagramQaPanel", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockUseOptionalAuth.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("prompts signed-out visitors to sign in with no axe violations", async () => {
    mockUseOptionalAuth.mockReturnValue({ user: null, isLoading: false });
    const { container } = render(
      <MemoryRouter initialEntries={["/p/chart-1"]}>
        <DiagramQaPanel publicSlug="chart-1" diagramType="chart" />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /sign in/i })).toBeTruthy();
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });

  it("lets signed-in students ask questions, shows source provenance, and has no axe violations", async () => {
    mockUseOptionalAuth.mockReturnValue({ user: { id: "u1" }, isLoading: false });
    mockApiFetch.mockResolvedValueOnce({
      answer: "For Score: maximum is 98 (Grace).",
      source: "local",
    });

    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={["/p/chart-1"]}>
        <DiagramQaPanel publicSlug="chart-1" diagramType="chart" />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/your question/i), "What is the max score?");
    await user.click(screen.getByRole("button", { name: /^ask$/i }));

    expect(await screen.findByText("For Score: maximum is 98 (Grace).")).toBeTruthy();
    expect(screen.getByText("Source: Figure data")).toBeTruthy();

    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  });
});

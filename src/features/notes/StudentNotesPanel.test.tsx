// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axe from "axe-core";
import StudentNotesPanel from "./StudentNotesPanel";
import type { FlowchartData } from "../../types/types";

const mockUseAuth = vi.fn();
vi.mock("../../auth/AuthProvider", () => ({
  useAuth: () => mockUseAuth(),
}));

const mockApiFetch = vi.fn();
vi.mock("../../lib/api", () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

const SAMPLE_FLOWCHART: FlowchartData = {
  nodes: [
    { id: "A", label: "Start", shape: "rectangle", coordinates: [[0, 0], [100, 50]] },
    { id: "B", label: "Check condition", shape: "diamond", coordinates: [[0, 80], [120, 140]] },
  ],
  edges: [{ id: "e1", source: "A", destination: "B" }],
};

describe("StudentNotesPanel", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
    });
    mockApiFetch.mockReset();
    mockUseAuth.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("lets signed-out students add, edit, and delete element-anchored notes in localStorage with no axe violations", async () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });
    const user = userEvent.setup();

    const { container } = render(
      <MemoryRouter initialEntries={["/p/loop-slug"]}>
        <StudentNotesPanel
          publicSlug="loop-slug"
          title="Loop"
          diagramType="flowchart"
          data={SAMPLE_FLOWCHART}
        />
      </MemoryRouter>
    );

    // Select a specific node target and save a note
    await user.selectOptions(screen.getByLabelText(/attach note to/i), "node:B");
    await user.type(screen.getByLabelText(/add a note/i), "Loop invariant holds here");
    await user.click(screen.getByRole("button", { name: /save note/i }));

    expect(await screen.findByText("About Node: Check condition")).toBeTruthy();
    expect(screen.getByText("Loop invariant holds here")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Note saved.");

    // Edit the note (verifying descriptive accessible button name)
    await user.click(
      screen.getByRole("button", { name: /edit note 1 about node: check condition: loop invariant holds here/i })
    );
    const editBox = screen.getByLabelText(/edit note 1 about node: check condition/i);
    await user.clear(editBox);
    await user.type(editBox, "Updated invariant note");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText("Updated invariant note")).toBeTruthy();

    // Run axe-core WCAG check on the rendered notes panel
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);

    // Delete the note (verifying descriptive accessible name and focus restoration to Add a note)
    await user.click(
      screen.getByRole("button", { name: /delete note 1 about node: check condition: updated invariant note/i })
    );
    expect(screen.queryByText("Updated invariant note")).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText(/add a note/i));
    });
  });

  it("syncs notes with the backend API when signed in", async () => {
    mockUseAuth.mockReturnValue({ user: { id: "u1" }, isLoading: false });
    mockApiFetch
      .mockResolvedValueOnce({
        notes: [
          {
            note_id: "n-1",
            target_key: "node:A",
            target_label: "Node: Start",
            body: "Existing server note",
          },
        ],
      })
      .mockResolvedValueOnce({
        note_id: "n-2",
        target_key: null,
        target_label: null,
        body: "Second note",
      });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/p/loop-slug"]}>
        <StudentNotesPanel
          publicSlug="loop-slug"
          title="Loop"
          diagramType="flowchart"
          data={SAMPLE_FLOWCHART}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText("Existing server note")).toBeTruthy();

    await user.type(screen.getByLabelText(/add a note/i), "Second note");
    await user.click(screen.getByRole("button", { name: /save note/i }));

    await waitFor(() => {
      expect(screen.getByText("Second note")).toBeTruthy();
    });
    expect(mockApiFetch).toHaveBeenCalledWith(
      "/p/loop-slug/notes",
      expect.objectContaining({ method: "POST", json: expect.objectContaining({ body: "Second note" }) })
    );
    // The body goes in `json`, which sets Content-Type: application/json. A pre-stringified `body` is sent
    // without that header, and the server reads it as an empty note ("Write a note before saving").
    const post = mockApiFetch.mock.calls.find((c) => c[0] === "/p/loop-slug/notes" && c[1]?.method === "POST");
    expect(post?.[1]).not.toHaveProperty("body");
  });

  it("on a student's own copy, reads and writes the notes by the copy's id, since it has no link", async () => {
    mockUseAuth.mockReturnValue({ user: { id: "u1" }, isLoading: false });
    mockApiFetch
      .mockResolvedValueOnce({
        notes: [{ note_id: "n-1", target_key: null, target_label: null, body: "Written on the original" }],
      })
      .mockResolvedValueOnce({ note_id: "n-2", target_key: null, target_label: null, body: "On my copy" });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/editor/copy-1"]}>
        <StudentNotesPanel flowchartId="copy-1" title="Loop (Copy)" diagramType="flowchart" data={SAMPLE_FLOWCHART} />
      </MemoryRouter>
    );
    // The original's note shows on the copy.
    expect(await screen.findByText("Written on the original")).toBeTruthy();
    expect(mockApiFetch.mock.calls[0][0]).toBe("/flowcharts/copy-1/notes");
    await user.type(screen.getByLabelText("Add a note"), "On my copy");
    await user.click(screen.getByRole("button", { name: /save note/i }));
    await waitFor(() => expect(screen.getByText("On my copy")).toBeTruthy());
    expect(mockApiFetch).toHaveBeenCalledWith(
      "/flowcharts/copy-1/notes",
      expect.objectContaining({ method: "POST", json: expect.objectContaining({ body: "On my copy" }) })
    );
  });

  it("announces an error when submitting an empty note", async () => {
    mockUseAuth.mockReturnValue({ user: null, isLoading: false });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/p/loop-slug"]}>
        <StudentNotesPanel
          publicSlug="loop-slug"
          title="Loop"
          diagramType="flowchart"
          data={SAMPLE_FLOWCHART}
        />
      </MemoryRouter>
    );

    await user.click(screen.getByRole("button", { name: /save note/i }));
    expect(screen.getByRole("alert").textContent).toContain("Write a note before saving.");
  });

  it("uploads local browser notes to the server when the user signs in", async () => {
    localStorage.setItem(
      "stem-access:notes:loop-slug",
      JSON.stringify([
        {
          note_id: "local-1",
          target_key: "node:A",
          target_label: "Node: Start",
          body: "Saved offline before sign-in",
        },
      ])
    );
    mockUseAuth.mockReturnValue({ user: { id: "u1" }, isLoading: false });
    mockApiFetch
      .mockResolvedValueOnce({ notes: [] })
      .mockResolvedValueOnce({
        note_id: "srv-1",
        target_key: "node:A",
        target_label: "Node: Start",
        body: "Saved offline before sign-in",
      });

    render(
      <MemoryRouter initialEntries={["/p/loop-slug"]}>
        <StudentNotesPanel
          publicSlug="loop-slug"
          title="Loop"
          diagramType="flowchart"
          data={SAMPLE_FLOWCHART}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText("Saved offline before sign-in")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Synced 1 local note to your account.");
    expect(localStorage.getItem("stem-access:notes:loop-slug")).toBeNull();
  });
});

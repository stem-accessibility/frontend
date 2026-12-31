// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));

import { ApiError, apiFetch } from "./api";

const answer = (status: number, statusText: string, body: string, type: string) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(body, { status, statusText, headers: { "content-type": type } })
  );

afterEach(() => vi.restoreAllMocks());

describe("errors whose body is not JSON", () => {
  it("never shows a server's HTML error page", async () => {
    const html = "<!doctype html> <html lang=en> <title>500 Internal Server Error</title> <h1>Internal Server Error</h1>";
    answer(500, "Internal Server Error", html, "text/html");
    const e = (await apiFetch("/x").catch((err) => err)) as ApiError;
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(500);
    expect(e.message).not.toMatch(/[<>]/);
    expect(e.message).toMatch(/server ran into a problem/);
    expect(e.payload).toBe(html); // kept for anyone who needs it
  });

  it("says a bad gateway is busy or restarting", async () => {
    answer(503, "Service Unavailable", "<html>upstream</html>", "text/html");
    const e = (await apiFetch("/x").catch((err) => err)) as ApiError;
    expect(e.message).toMatch(/busy or restarting/);
  });

  it("keeps a short plain-text message, and the server's own JSON error", async () => {
    answer(400, "Bad Request", "Not a PDF.", "text/plain");
    expect(((await apiFetch("/x").catch((err) => err)) as ApiError).message).toBe("400 Bad Request: Not a PDF.");
    vi.restoreAllMocks();
    answer(409, "Conflict", JSON.stringify({ error: "Already being read" }), "application/json");
    expect(((await apiFetch("/x").catch((err) => err)) as ApiError).message).toBe("409 Conflict: Already being read");
  });
});

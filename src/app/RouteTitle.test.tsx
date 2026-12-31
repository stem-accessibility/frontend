// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import RouteTitle from "./RouteTitle";
import { useDocumentTitle } from "../lib/useDocumentTitle";

afterEach(cleanup);

function SharedImage({ title }: { title: string | null }) {
  useDocumentTitle(title ? `${title} | STEM-Accessibility` : null);
  return <p>shared image</p>;
}

function renderAt(path: string, imageTitle: string | null = null) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <RouteTitle />
      <Routes>
        <Route path="/" element={<Link to="/about">About</Link>} />
        <Route path="/about" element={<Link to="/unknown">Unknown route</Link>} />
        <Route path="/p/:public_slug" element={<SharedImage title={imageTitle} />} />
        <Route path="*" element={<p>not found</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("RouteTitle", () => {
  it("updates the title when navigating, including to an unknown route", async () => {
    const user = userEvent.setup();
    renderAt("/");
    expect(document.title).toBe("STEM-Accessibility: make STEM images accessible");

    await user.click(screen.getByRole("link", { name: "About" }));
    await waitFor(() => expect(document.title).toBe("About | STEM-Accessibility"));

    await user.click(screen.getByRole("link", { name: "Unknown route" }));
    await waitFor(() => expect(document.title).toBe("Page not found | STEM-Accessibility"));
  });

  it("uses a shared image's title after it loads", async () => {
    renderAt("/p/abc", "Class assignment");
    await waitFor(() => expect(document.title).toBe("Class assignment | STEM-Accessibility"));
  });

  it("keeps the route title while a shared image has no loaded title", async () => {
    renderAt("/p/abc");
    await waitFor(() => expect(document.title).toBe("Shared STEM image | STEM-Accessibility"));
  });
});

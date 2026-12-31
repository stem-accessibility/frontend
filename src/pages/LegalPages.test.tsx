// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";
import { PrivacyPage, TermsPage } from "./LegalPages";
import { pageTitleFor } from "../app/pageTitles";

afterEach(cleanup);
const show = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe.each([
  ["Privacy policy", PrivacyPage, "/terms"],
  ["Terms of use", TermsPage, "/privacy"],
] as const)("%s", (name, Page, otherPath) => {
  it("has one h1, h2 sections in order, a link to the other page and no axe violations", async () => {
    const { container } = show(<Page />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([name]);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThanOrEqual(4);
    expect(container.querySelector(`a[href="${otherPath}"]`)).toBeTruthy();
    for (const l of screen.getAllByRole("link", { name: "stem-accessibility@uw.edu" })) expect(l.getAttribute("href")).toBe("mailto:stem-accessibility@uw.edu");
    const result = await axe.run(container);
    expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});

describe("Privacy policy and Google user data", () => {
  it("states what is accessed, how it is used, who gets it, how it is protected, kept and removed, with the Limited Use statement", () => {
    show(<PrivacyPage />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(["Google user data", "How we protect your information"])
    );
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/Only your email address and your name/);
    expect(text).toMatch(/Only to create your STEM-Accessibility account/);
    expect(text).toMatch(/do not send it to any AI models/);
    expect(text).toMatch(/Who we share it with/);
    expect(text).toMatch(/encrypted \(HTTPS\) connections/);
    expect(text).toMatch(/For as long as your account exists/);
    expect(text).toMatch(/adhere to the Google API Services User Data Policy.*including the Limited Use requirements/);
    expect(screen.getByRole("link", { name: /Google API Services User Data Policy/ }).getAttribute("href")).toBe(
      "https://developers.google.com/terms/api-services-user-data-policy"
    );
    expect(screen.getByRole("link", { name: "stem-access.org" }).getAttribute("href")).toBe("https://stem-access.org");
  });
});

describe("page titles", () => {
  it("names the two pages", () => {
    expect(pageTitleFor("/privacy")).toBe("Privacy policy | STEM-Accessibility");
    expect(pageTitleFor("/terms")).toBe("Terms of use | STEM-Accessibility");
  });
});

// @vitest-environment jsdom
// A chart with more than one series (several lines, or bars side by side) lets the reader switch which is shown.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChartRowView, { chartOf, seriesOf } from "./ChartRowView";

afterEach(cleanup);

const data = {
  dataset: {
    columns: ["Year", "North", "South"],
    rows: [
      { Year: "2023", North: 14, South: 9 },
      { Year: "2024", North: 20, South: 11 },
    ],
  },
  config: { preset: "line", categoryColumn: "Year", valueColumn: "North", yLabel: "North" },
};

describe("choosing the series", () => {
  it("lists the number columns that are not the label column", () => {
    expect(seriesOf(chartOf(data)!)).toEqual(["North", "South"]);
  });

  it("shows a picker on the visual chart, and the sound view, starting at the saved series", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChartRowView data={data} view="visual" />);
    const pick = screen.getByLabelText("Series to show") as HTMLSelectElement;
    expect(pick.value).toBe("North");
    await user.selectOptions(pick, "South");
    expect((screen.getByLabelText("Series to show") as HTMLSelectElement).value).toBe("South");
    expect(screen.getByRole("img", { name: /South by/ })).toBeTruthy();
    rerender(<ChartRowView data={data} view="sound" />);
    expect(screen.getByLabelText("Series to show")).toBeTruthy();
  });

  it("has no picker when there is only one series", () => {
    const one = { ...data, dataset: { columns: ["Year", "North"], rows: data.dataset.rows.map(({ Year, North }) => ({ Year, North })) } };
    render(<ChartRowView data={one} view="visual" />);
    expect(screen.queryByLabelText("Series to show")).toBeNull();
  });
});

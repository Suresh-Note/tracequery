import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ChartReportPage from "./ChartReportPage";
import { api } from "../api";

vi.mock("../components/ChartBlock", () => ({default: () => null}));
vi.mock("../components/DownloadReportButton", () => ({default: () => null}));
vi.mock("../api", () => ({api: {reports: vi.fn(), datasetQuestions: vi.fn(), chartReportStream: vi.fn()}}));

it("shows starter questions returned for the selected table", async () => {
  api.reports.mockResolvedValue({reports: []});
  api.datasetQuestions.mockResolvedValue({questions: ["How many payments have a missing amount?"]});
  render(<ChartReportPage tables={[{table_name: "payments"}]} initialTable="payments" />);
  expect(await screen.findByRole("button", {name: "How many payments have a missing amount?"})).toBeVisible();
  expect(api.datasetQuestions).toHaveBeenCalledWith("payments");
});

it("uses the selected batch as the scope for one report", async () => {
  api.reports.mockResolvedValue({reports: []});
  api.chartReportStream.mockResolvedValue();
  render(<ChartReportPage tables={["rentals","payments","customers"].map(table_name => ({table_name}))}
    initialTable={["rentals","payments"]} />);
  expect(screen.getByLabelText("rentals")).toBeChecked();
  expect(screen.getByLabelText("customers")).not.toBeChecked();
  fireEvent.click(screen.getByRole("button", {name: /how many records are in each/i}));
  await waitFor(() => expect(api.chartReportStream).toHaveBeenCalledWith(
    expect.any(String), ["rentals","payments"], expect.any(Function)
  ));
});

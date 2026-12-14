import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { waitFor } from "@testing-library/react";
import DataIngestionPage from "./DataIngestionPage";
import { api } from "../api";

vi.mock("../api", () => ({ api: {
  checkData: vi.fn(), clean: vi.fn(), ingestCleaned: vi.fn(), joinSuggestions: vi.fn(), reviewCleaned: vi.fn(), reviewDataset: vi.fn(),
} }));

it("opens a saved dataset from the action beside delete", async () => {
  api.reviewDataset.mockResolvedValue({ columns: ["code"], rows: [["007"]], has_more: false });
  render(<DataIngestionPage tables={[{ table_name: "rentals", row_count: 1 }]} />);
  const button = screen.getByRole("button", { name: "Review rentals" });
  expect(button.nextElementSibling.title).toBe("Delete rentals");
  fireEvent.click(button);
  expect(await screen.findByText("007")).toBeVisible();
  expect(api.reviewDataset).toHaveBeenCalledWith("rentals", 0);
});

it("imports a batch and retries only the failed file before opening the selected dataset", async () => {
  const files = ["rentals", "payments"].map(name => new File(["id\n1"], name + ".csv"));
  api.checkData.mockImplementation(async f => ({filename: f.name, target_table: f.name.split(".")[0], raw_rows: 1, total_missing: 0}));
  api.clean.mockResolvedValueOnce({table_name: "rentals"}).mockRejectedValueOnce(new Error("Please retry")).mockResolvedValueOnce({table_name: "payments"});
  api.joinSuggestions.mockResolvedValue({suggestions: []});
  const explore = vi.fn();
  const {container} = render(<DataIngestionPage tables={[]} onExplore={explore} />);
  fireEvent.change(container.querySelector("input[type=file]"), {target: {files}});
  fireEvent.click(await screen.findByRole("button", {name: "Import 2 files"}));
  expect(await screen.findByText("Please retry")).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name: "Import 1 file"}));
  await waitFor(() => expect(screen.getAllByText(/Imported ·/)).toHaveLength(2));
  fireEvent.click(screen.getByRole("button", {name: "Explore payments"}));
  expect(explore).toHaveBeenCalledWith("payments");
});

it("defaults to empty and submits only the chosen column replacement", async () => {
  api.checkData.mockResolvedValue({ filename: "rentals.csv", raw_rows: 3, missing_by_column: [
    { column: "end_date", missing: 1, kind: "date" }, { column: "region", missing: 1, kind: "text" }] });
  api.clean.mockResolvedValue({ table_name: "rentals", filled_by_column: {region: 1} });
  api.joinSuggestions.mockResolvedValue({ suggestions: [] });
  const { container } = render(<DataIngestionPage tables={[]} />);
  const file = new File(["end_date,region"], "rentals.csv");
  fireEvent.change(container.querySelector("input[type=file]"), { target: {files: [file]} });
  expect(await screen.findByLabelText("Empty values in end_date")).toHaveValue("keep");
  fireEvent.change(screen.getByLabelText("Empty values in region"), {target: {value: "replace"}});
  const submit = screen.getByRole("button", {name: /clean & ingest data/i});
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Replacement for region"), {target: {value: "Unknown"}});
  fireEvent.click(submit);
  expect(await screen.findByText("region · 1 empty cells replaced")).toBeVisible();
  expect(api.clean).toHaveBeenCalledWith(file, false, {region: "Unknown"});
});

it("shows the audit before cleaning and submits the chosen duplicate policy once", async () => {
  api.checkData.mockResolvedValue({ filename: "orders.csv", raw_rows: 2, raw_cols: 1, duplicate_count: 1, health_score: 100 });
  api.clean.mockResolvedValue({ table_name: "orders", raw_rows: 2, cleaned_rows: 1, missing_remaining: 0,
    columns: ["id"], preview: [], quality_score: 100, warnings: ["Column profile refresh failed."] });
  api.joinSuggestions.mockResolvedValue({ suggestions: [] });
  const { container } = render(<DataIngestionPage tables={[]} />);
  const file = new File(["id\n001\n001"], "orders.csv");
  fireEvent.change(container.querySelector("input[type=file]"), { target: { files: [file] } });
  const option = await screen.findByRole("checkbox", { name: /remove identical rows/i });
  expect(option.checked).toBe(false);
  fireEvent.click(option);
  fireEvent.click(screen.getByRole("button", { name: /clean & ingest data/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Column profile refresh failed");
  expect(api.clean).toHaveBeenCalledWith(file, true, {});
  expect(api.ingestCleaned).not.toHaveBeenCalled();
});

it("reviews flagged records and pages through the saved CSV", async () => {
  api.checkData.mockResolvedValue({ filename: "rentals.csv", raw_rows: 26, review_columns: ["code"],
    review: [{ label: "Missing values", count: 1, records: [{ number: 26, values: [null] }] }] });
  api.clean.mockResolvedValue({ cleaned_filename: "cleaned_rentals.csv", table_name: "rentals" });
  api.joinSuggestions.mockResolvedValue({ suggestions: [] });
  api.reviewCleaned.mockResolvedValueOnce({ columns: ["code"], rows: Array.from({length: 25}, () => ["001"]), has_more: true })
    .mockResolvedValueOnce({ columns: ["code"], rows: [[""]], has_more: false });
  const { container } = render(<DataIngestionPage tables={[]} />);
  fireEvent.change(container.querySelector("input[type=file]"), { target: {files: [new File(["code"], "rentals.csv")]} });
  fireEvent.click(await screen.findByText("Review affected rows"));
  expect(screen.getByRole("cell", {name: "Empty value"})).toBeEmptyDOMElement();
  fireEvent.click(screen.getByRole("button", {name: /clean & ingest data/i}));
  fireEvent.click(await screen.findByRole("button", {name: "Review cleaned CSV"}));
  expect(await screen.findByText("Records 1–25")).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name: "Next"}));
  expect(await screen.findByText("Records 26–26")).toBeVisible();
  expect(api.reviewCleaned).toHaveBeenLastCalledWith("cleaned_rentals.csv", 25);
  expect(screen.getByRole("button", {name: "Next"})).toBeDisabled();
});

it("previews the inferred types and padded identifiers before approving an import", async () => {
  api.checkData.mockResolvedValue({ filename: "orders.csv", raw_rows: 2, raw_cols: 2,
    column_types: {code: "text", quantity: "integer"}, review_columns: ["code", "quantity"],
    preview: [["00123", 2], ["00007", 0]] });
  const { container } = render(<DataIngestionPage tables={[]} />);
  fireEvent.change(container.querySelector("input[type=file]"), {
    target: {files: [new File(["code,quantity"], "orders.csv")]},
  });
  expect(await screen.findByText("Preview before import")).toBeVisible();
  expect(screen.getByRole("columnheader", {name: /quantity.*integer/})).toBeVisible();
  expect(screen.getByRole("cell", {name: "00123"})).toBeVisible();
  expect(screen.getByText(/2 rows.*2 columns/)).toBeVisible();
});


it("previews expected rental blanks and submits the approved rule", async () => {
  const records = [{number: 1, values: ["active", null]}];
  api.checkData.mockResolvedValue({filename: "rentals.csv", raw_rows: 3, raw_cols: 2,
    review_columns: ["status", "end_date"], header_changes: {"End Date": "end_date"},
    missing_by_column: [{column: "End Date", missing: 3, unique_missing: 2, kind: "date"}],
    duplicates_after_cleaning: 1,
    end_date_by_status: {active: {count: 2, unique_count: 1, records},
      closed: {count: 1, unique_count: 1, records: [{number: 3, values: ["closed", null]}]}}});
  api.clean.mockResolvedValue({table_name: "rentals", cleaned_rows: 2, missing_remaining: 2});
  const {container} = render(<DataIngestionPage tables={[]} />);
  const file = new File(["status,end_date"], "rentals.csv");
  fireEvent.change(container.querySelector("input[type=file]"), {target: {files: [file]}});
  fireEvent.click(await screen.findByLabelText("Allow a blank end date when status is active"));
  expect(screen.getByLabelText("Empty values in End Date")).toBeDisabled();
  expect(screen.getByText(/2 expected blanks · 1 cells needing review/)).toBeVisible();
  fireEvent.click(screen.getByLabelText("Remove identical rows after cleaning"));
  expect(screen.getByText(/1 expected blanks · 1 cells needing review/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name: /clean & ingest data/i}));
  expect(api.clean).toHaveBeenCalledWith(file, true, {}, true);
});

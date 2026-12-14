import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import DatasetQuery from "./DatasetQuery";

const rentals = { table_name: "rentals", row_count: 180 };

it("opens the only dataset after loading without asking for a selection", () => {
  const { rerender } = render(<DatasetQuery loading tables={[]} />);
  rerender(<DatasetQuery tables={[rentals]} />);
  expect(screen.getByLabelText("Business question")).toBeEnabled();
  expect(screen.queryByText("Choose a dataset")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Read-only SQL")).toHaveValue('SELECT * FROM "dataset_rentals" LIMIT 25');
});

it("lets users choose among datasets and resets the draft when switching", () => {
  render(<DatasetQuery tables={[rentals, {table_name: "sales", row_count: 1}]} />);
  expect(screen.queryByLabelText("Business question")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: /rentals.*180 rows/}));
  fireEvent.click(screen.getByRole("button", {name:"SQL editor"}));
  fireEvent.change(screen.getByLabelText("Read-only SQL"), {target:{value:"SELECT 1"}});
  fireEvent.click(screen.getByRole("button", {name: /sales.*1 row/}));
  expect(screen.getByLabelText("Read-only SQL")).toHaveValue('SELECT * FROM "dataset_sales" LIMIT 25');
});

it("opens documentation and restores the chat draft", async () => {
  render(<DatasetQuery tables={[rentals]} />);
  fireEvent.change(screen.getByLabelText("Business question"), {target:{value:"Count my rentals"}});
  fireEvent.click(screen.getByRole("link", {name:"Documentation"}));
  expect(await screen.findByRole("heading", {name:"Dataset documentation"})).toBeVisible();
  expect(screen.getByLabelText("Term")).toBeVisible();
  expect(screen.getByLabelText("Business question")).not.toBeVisible();
  fireEvent.click(screen.getByRole("link", {name:"Chat"}));
  await screen.findByRole("heading", {name:"Ask a question"});
  expect(screen.getByLabelText("Business question")).toHaveValue("Count my rentals");
});

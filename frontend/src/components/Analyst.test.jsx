import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Analyst from "./Analyst";
import { api } from "../api";

vi.mock("../api", () => ({api: {askDataset: vi.fn(), analystModels: vi.fn().mockResolvedValue({
  default: "openai/gpt-oss-120b", models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
})}}));

it("keeps previous turns visible and submits only the edited question with current consent", async () => {
  api.askDataset.mockResolvedValueOnce({action:"clarify", question:"Which metric?"})
    .mockResolvedValueOnce({action:"clarify", question:"Which period?"});
  const view = render(<Analyst name="rentals" />);
  await screen.findByRole("option", {name:"Qwen 3.8 27B"});
  const input = screen.getByRole("textbox", {name:"Business question"});
  fireEvent.change(screen.getByLabelText("Groq model"), {target:{value:"qwen/qwen3.8-27b"}});
  fireEvent.click(screen.getByText("How many records are there?"));
  fireEvent.click(screen.getByRole("button", {name:"Ask analyst"}));
  await screen.findByText(/Which metric/);
  expect(input.value).toBe("How many records are there?");
  fireEvent.change(input, {target:{value:"What is the total rent?"}});
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.keyDown(input, {key:"Enter"});
  await screen.findByText(/Which period/);
  expect(screen.getByText(/Which metric/)).toBeVisible();
  expect(api.askDataset.mock.calls).toEqual([
    ["rentals","How many records are there?",false,undefined],
    ["rentals","What is the total rent?",true,"qwen/qwen3.8-27b"]
  ]);
  view.unmount();
  render(<Analyst name="sales" />);
  await screen.findByRole("option", {name:"Qwen 3.8 27B"});
  expect(screen.getByLabelText("Groq model")).toHaveValue("qwen/qwen3.8-27b");
});


it("runs the selected clarification on the confirmed dataset", async () => {
  api.askDataset.mockResolvedValueOnce({action:"clarify", question:"Which payment metric?",
    choices:[{label:"Use payments · Highest total paid", dataset:"payments", question:"Which customer paid the highest total amount?"}]})
    .mockResolvedValueOnce({action:"clarify", question:"Dataset was replaced", choices:[]});
  render(<Analyst name="customers" />);
  fireEvent.change(screen.getByLabelText("Business question"), {target:{value:"which customer highly paid?"}});
  fireEvent.click(screen.getByRole("button", {name:"Ask analyst"}));
  fireEvent.click(await screen.findByRole("button", {name:"Use payments · Highest total paid"}));
  await screen.findByText("Dataset was replaced");
  expect(api.askDataset).toHaveBeenLastCalledWith("payments","Which customer paid the highest total amount?",false,undefined);
});

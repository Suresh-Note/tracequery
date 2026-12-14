import { fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import WorkspacePage from "./WorkspacePage";

it("filters the library and opens the chosen dataset for analysis", () => {
  const ask = vi.fn();
  render(<WorkspacePage tables={[{ table_name: "orders", row_count: 23 }, { table_name: "returns", row_count: 4 }]} ask={ask} />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "RET" } });
  expect(screen.queryByRole("button", { name: "Explore orders" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Explore returns" }));
  expect(ask).toHaveBeenCalledWith("returns");
});

it("distinguishes a failed library load from an empty workspace", () => {
  const refresh = vi.fn();
  render(<WorkspacePage tables={[]} error refresh={refresh} />);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.queryByText("Your imported datasets will appear here.")).toBeNull();
});

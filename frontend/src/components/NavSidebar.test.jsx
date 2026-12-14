import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import NavSidebar from "./NavSidebar";

it("resizes, remembers the width and resets the sidebar", () => {
  const view = render(<NavSidebar activeTab="chart" />);
  const divider = screen.getByRole("separator");
  divider.setPointerCapture = vi.fn();
  fireEvent.pointerDown(divider, { pointerId: 1, isPrimary: true, button: 0, clientX: 228 });
  fireEvent.pointerMove(divider, { pointerId: 1, isPrimary: true, clientX: 288 });
  fireEvent.lostPointerCapture(divider, { pointerId: 1 });
  expect(divider).toHaveAttribute("aria-valuenow", "288");
  view.unmount();
  render(<NavSidebar activeTab="chart" />);
  const restored = screen.getByRole("separator");
  expect(restored).toHaveAttribute("aria-valuenow", "288");
  fireEvent.keyDown(restored, { key: "ArrowLeft" });
  expect(restored).toHaveAttribute("aria-valuenow", "276");
  fireEvent.doubleClick(restored);
  expect(restored).toHaveAttribute("aria-valuenow", "228");
  fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
  expect(screen.queryByRole("separator")).toBeNull();
});

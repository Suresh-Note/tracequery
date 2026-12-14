import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import LoginPage from "./LoginPage";
import { api } from "../api";

vi.mock("../api", () => ({ api: { auth: { login: vi.fn(), register: vi.fn() } }, CONNECTION_MESSAGE: "Unavailable" }));

it.each(["Sign in", "Create account"])("reads autofilled fields on %s", async (action) => {
  const onLoggedIn = vi.fn();
  render(<LoginPage onLoggedIn={onLoggedIn} />);
  const register = action === "Create account";
  if (register) fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
  // Password managers can fill the DOM without a React change event.
  screen.getByLabelText("Email address").value = "person@example.test";
  screen.getByLabelText("Password", { exact: true }).value = "Saved pass 123 ";
  if (register) screen.getByLabelText("Confirm password", { exact: true }).value = "Saved pass 123 ";
  const request = register ? api.auth.register : api.auth.login;
  request.mockResolvedValue({ token: "test-token", email: "person@example.test" });
  fireEvent.click(screen.getByRole("button", { name: action, exact: true }));
  await waitFor(() => expect(onLoggedIn).toHaveBeenCalledWith("test-token", "person@example.test"));
  expect(request).toHaveBeenCalledWith("person@example.test", "Saved pass 123 ");
});

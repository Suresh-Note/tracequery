import { describe, it, expect } from "vitest";
import { kpiColor } from "./kpiColor";

describe("kpiColor", () => {
  it("maps each known color_class to its CSS variable", () => {
    expect(kpiColor("accent")).toBe("var(--primary)");
    expect(kpiColor("good")).toBe("var(--success)");
    expect(kpiColor("bad")).toBe("var(--danger)");
    expect(kpiColor("warn")).toBe("var(--warning)");
  });

  it("falls back to the default text color for an unknown or missing class", () => {
    expect(kpiColor("something_unexpected")).toBe("var(--text)");
    expect(kpiColor(undefined)).toBe("var(--text)");
  });
});

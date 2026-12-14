import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ChartBlock from "./ChartBlock";

// react-plotly.js renders onto a <canvas>/WebGL surface jsdom doesn't
// implement; stand in with a stub that just records the props it was given
// so we can assert on what ChartBlock computed without needing a real chart.
vi.mock("./Plot", () => ({
  default: (props) => (
    <div data-testid="plot" data-layout={JSON.stringify(props.layout)} />
  ),
}));

const chart = {
  data: [{ type: "bar", x: ["a", "b"], y: [1, 2] }],
  layout: { title: "In-figure Title" },
};

describe("ChartBlock", () => {
  it("prefers the title prop over the figure's own layout.title", () => {
    render(<ChartBlock chartJson={chart} title="Explicit Title" />);
    expect(screen.getByText("Explicit Title")).toBeInTheDocument();
  });

  it("falls back to layout.title when no title prop is given", () => {
    render(<ChartBlock chartJson={chart} />);
    expect(screen.getByText("In-figure Title")).toBeInTheDocument();
  });

  it("strips layout.title before handing layout to Plotly, so it never double-renders", () => {
    render(<ChartBlock chartJson={chart} title="Explicit Title" />);
    const layout = JSON.parse(screen.getByTestId("plot").dataset.layout);
    expect(layout.title).toBeUndefined();
  });

  it("accepts a JSON string form of the chart, not just an object", () => {
    render(<ChartBlock chartJson={JSON.stringify(chart)} title="From String" />);
    expect(screen.getByText("From String")).toBeInTheDocument();
  });

  it("renders nothing for malformed JSON instead of throwing", () => {
    const { container } = render(<ChartBlock chartJson="{not valid json" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when handed the wrong shape (regression guard: a caller passing the whole {title, group, chart} wrapper instead of unwrapping .chart)", () => {
    const wrongShape = { title: "Revenue", group: "kpis", chart };
    const { container } = render(<ChartBlock chartJson={wrongShape} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("widens the left margin for horizontal bar charts so category labels don't clip", () => {
    const horizontal = { data: [{ type: "bar", orientation: "h", x: [1, 2], y: ["Taylor Swift", "b"] }] };
    render(<ChartBlock chartJson={horizontal} title="H" />);
    const layout = JSON.parse(screen.getByTestId("plot").dataset.layout);
    expect(layout.margin.l).toBe(90);
  });

  it("uses the narrower default margin for non-horizontal charts", () => {
    render(<ChartBlock chartJson={chart} title="V" />);
    const layout = JSON.parse(screen.getByTestId("plot").dataset.layout);
    expect(layout.margin.l).toBe(46);
  });
});

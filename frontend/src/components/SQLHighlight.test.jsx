import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import SQLHighlight from "./SQLHighlight";

function renderSQL(sql) {
  return render(<SQLHighlight sql={sql} />).container.querySelector("code");
}

it("shows grouped SQL one clause per line and distinguishes functions from keywords", () => {
  const sql = `SELECT product_category, COUNT(*) AS rental_count
FROM dataset_rentals
WHERE product_category IS NOT NULL
GROUP BY product_category
HAVING COUNT(*) = 60
ORDER BY product_category;`;
  const code = renderSQL(sql.replaceAll("\n", " "));
  expect(code.textContent).toBe(sql);
  expect(code.querySelector(".sql-kw")).toHaveTextContent("SELECT");
  expect(code.querySelector(".sql-fn")).toHaveTextContent("COUNT");
  expect(code.querySelector(".sql-num")).toHaveTextContent("60");
});

it("indents subqueries and keeps window ordering inline", () => {
  const code = renderSQL("SELECT category FROM (SELECT category, RANK() OVER (ORDER BY COUNT(*) DESC) AS rnk FROM rentals GROUP BY category) WHERE rnk = 1");
  expect(code.textContent).toBe(`SELECT category
FROM (
  SELECT category,
    RANK() OVER (ORDER BY COUNT(*) DESC) AS rnk
  FROM rentals
  GROUP BY category
)
WHERE rnk = 1`);
});

it("leaves quotes, comment boundaries and joined clauses intact", () => {
  const sql = `select "from", [order by], 'it''s  WHERE' /* FROM */
from rentals -- WHERE category
left outer join items on rentals.id = items.id`;
  expect(renderSQL(sql).textContent).toBe(sql);
});

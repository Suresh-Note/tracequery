const KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "ON", "AS",
  "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "CROSS",
  "GROUP", "BY", "ORDER", "HAVING", "LIMIT", "OFFSET", "UNION",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE",
  "CREATE", "TABLE", "ALTER", "DROP", "INDEX", "VIEW",
  "WITH", "DISTINCT", "ALL", "EXISTS", "BETWEEN", "LIKE", "IS",
  "NULL", "TRUE", "FALSE", "CASE", "WHEN", "THEN", "ELSE", "END",
  "ASC", "DESC", "OVER", "PARTITION", "EXCEPT", "INTERSECT",
  "USING", "IF", "RECURSIVE", "WINDOW",
]);

const WINDOW_FUNCTIONS = new Set([
  "DENSE_RANK", "ROW_NUMBER", "RANK", "NTILE", "LAG", "LEAD", "FIRST_VALUE", "LAST_VALUE",
]);

const FUNCTIONS = new Set([
  ...WINDOW_FUNCTIONS,
  "COUNT", "SUM", "AVG", "MIN", "MAX", "COALESCE", "CAST",
  "IFNULL", "NULLIF", "LENGTH", "SUBSTR", "SUBSTRING", "TRIM",
  "UPPER", "LOWER", "REPLACE", "ROUND", "ABS", "DATE", "STRFTIME",
  "GROUP_CONCAT", "TOTAL", "TYPEOF", "INSTR", "PRINTF",
  "JULIANDAY", "DATETIME", "TIME", "UNIXEPOCH",
]);

function tokenize(sql) {
  const tokens = [];
  let i = 0;
  while (i < sql.length) {
    // Whitespace
    if (/\s/.test(sql[i])) {
      let start = i;
      while (i < sql.length && /\s/.test(sql[i])) i++;
      tokens.push({ type: "ws", value: sql.slice(start, i) });
      continue;
    }
    // Keep quoted names and literals intact, including doubled quote escapes.
    if (["'", '"', "`", "["].includes(sql[i])) {
      const start = i;
      const quote = sql[i++];
      const end = quote === "[" ? "]" : quote;
      while (i < sql.length) {
        if (sql[i++] !== end) continue;
        if (end === "]" || sql[i] !== end) break;
        i++;
      }
      tokens.push({ type: quote === "'" ? "string" : "ident", value: sql.slice(start, i) });
      continue;
    }
    if (sql.startsWith("/*", i)) {
      const start = i;
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? sql.length : end + 2;
      tokens.push({ type: "comment", value: sql.slice(start, i) });
      continue;
    }
    // Number
    if (/\d/.test(sql[i]) && (i === 0 || /[\s,=(><+\-*/]/.test(sql[i - 1]))) {
      let start = i;
      while (i < sql.length && /[\d.]/.test(sql[i])) i++;
      tokens.push({ type: "number", value: sql.slice(start, i) });
      continue;
    }
    // Word (identifier or keyword)
    if (/[a-zA-Z_]/.test(sql[i])) {
      let start = i;
      while (i < sql.length && /[a-zA-Z0-9_]/.test(sql[i])) i++;
      const word = sql.slice(start, i);
      const upper = word.toUpperCase();
      if (KEYWORDS.has(upper)) {
        tokens.push({ type: "keyword", value: word });
      } else if (FUNCTIONS.has(upper) && /^\s*\(/.test(sql.slice(i))) {
        tokens.push({ type: "function", value: word });
      } else {
        tokens.push({ type: "ident", value: word });
      }
      continue;
    }
    // Single-line comment
    if (sql[i] === "-" && sql[i + 1] === "-") {
      let start = i;
      while (i < sql.length && sql[i] !== "\n") i++;
      tokens.push({ type: "comment", value: sql.slice(start, i) });
      continue;
    }
    // Operators / punctuation
    let start = i;
    i++;
    tokens.push({ type: "punct", value: sql.slice(start, i) });
  }
  return tokens;
}

const CLAUSES = new Set([
  "SELECT", "FROM", "WHERE", "GROUP", "HAVING", "ORDER", "LIMIT",
  "UNION", "EXCEPT", "INTERSECT", "WINDOW",
]);
const JOIN_TYPES = new Set(["LEFT", "RIGHT", "FULL", "CROSS", "INNER"]);

// Only reflow query clauses. ORDER BY inside OVER(...) stays with the function.
function format(tokens) {
  const output = [];
  const queryDepths = [0];
  let depth = 0;
  let space = "";
  let previous = "";
  for (const token of tokens) {
    if (token.type === "ws") {
      space = token.value.includes("\n") ? "\n" : " ";
      continue;
    }
    const word = token.type === "keyword" ? token.value.toUpperCase() : token.value;
    let lineBreak = false;
    if (previous === "(" && (word === "SELECT" || word === "WITH")) {
      queryDepths.push(depth);
      lineBreak = true;
    }
    if (depth === queryDepths.at(-1)) {
      if (word === ")" && depth > 0) {
        queryDepths.pop();
        lineBreak = true;
      } else if (CLAUSES.has(word) || JOIN_TYPES.has(word) ||
          (word === "JOIN" && !JOIN_TYPES.has(previous) && previous !== "OUTER")) {
        lineBreak = true;
      }
    }
    const windowColumn = previous === "," && token.type === "function" &&
      WINDOW_FUNCTIONS.has(word.toUpperCase()) && depth === queryDepths.at(-1);
    if (output.length && (lineBreak || windowColumn || space === "\n")) {
      space = "\n" + "  ".repeat(queryDepths.length - 1) + (windowColumn ? "  " : "");
    }
    if (output.length && space) output.push(space);
    output.push(token);
    if (word === "(") depth++;
    if (word === ")") depth--;
    previous = word;
    space = "";
  }
  return output;
}

export default function SQLHighlight({ sql }) {
  if (!sql) return null;
  const tokens = format(tokenize(sql));
  return (
    <code className="sql-highlighted">
      {tokens.map((t, i) => {
        if (typeof t === "string") return t;
        switch (t.type) {
          case "keyword":  return <span key={i} className="sql-kw">{t.value}</span>;
          case "function": return <span key={i} className="sql-fn">{t.value}</span>;
          case "string":   return <span key={i} className="sql-str">{t.value}</span>;
          case "number":   return <span key={i} className="sql-num">{t.value}</span>;
          case "comment":  return <span key={i} className="sql-cmt">{t.value}</span>;
          default:         return <span key={i}>{t.value}</span>;
        }
      })}
    </code>
  );
}

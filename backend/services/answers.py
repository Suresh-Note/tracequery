"""Describe the executed rows without another query or provider call."""
import re

from backend.services.charts import figure


def _label(name):
    text = name.replace("_", " ")
    return text[:1].upper() + text[1:]


def _list_names(names):
    if len(names) <= 2:
        return " and ".join(names)
    return ", ".join(names[:-1]) + ", and " + names[-1]


def counted(n, unit):
    if n == 1 and unit.endswith("s") and not unit.endswith(("ss", "us", "is")):
        unit = unit[:-3] + "y" if unit.endswith("ies") else unit[:-1]
    return f"{n:,} {unit}"


def _group_answer(rows, group):
    names = [str(row[0]) for row in rows]
    label = _label(group.column)
    count = len(names)
    amount = counted(group.count, group.unit)
    if not count:
        headline = f"No {group.plural_label} have exactly {amount}."
    elif count == 1:
        headline = f"{names[0]} has exactly {amount}."
    elif count <= 5 and sum(map(len, names)) <= 120:
        headline = f"{_list_names(names)} each have exactly {amount}."
    else:
        headline = f"{count:,} {group.plural_label} have exactly {amount} each."
    points = [(row[0], row[1]) for row in rows]
    unit = _label(group.unit)
    summary = ""
    if count > 1:
        total = sum(row[1] for row in rows)
        summary = f"{total:,} {group.unit} across {count:,} matching {group.plural_label}."
    return {"headline": headline, "labels": [label, unit], "note": summary,
            "chart": figure(points, label, unit) if 1 < count <= 20 else None}


def present(result, question, *, group=None):
    columns, rows = result["columns"], result["rows"]
    if group:
        return _group_answer(rows, group)
    count = len(rows)
    answer = {"headline": f"{count} matching {'row' if count == 1 else 'rows'}.",
              "chart": None, "note": "", "labels": [_label(c) for c in columns]}
    if not rows:
        answer["headline"] = "No rows matched this question. Check the filters or date range."
        return answer
    if any(value is None for row in rows for value in row):
        answer["note"] = "A dash in the table marks a missing value."
    if len(columns) == 1 and count == 1:
        value = rows[0][0]
        answer["headline"] = (f"{columns[0]}: {value}." if value is not None
                              else f"No value was available for {columns[0]}.")
        return answer
    if len(columns) == 1 and count <= 5 and all(isinstance(row[0], str) for row in rows):
        names = [row[0] for row in rows]
        if sum(map(len, names)) <= 120:
            answer["headline"] = f"{_list_names(names)} match your question."
        return answer
    if count == 1 and len(columns) > 1:
        answer["headline"] = " · ".join(
            f"{column}: {value if value is not None else 'missing'}"
            for column, value in zip(columns, rows[0])
        )
    if len(columns) != 2:
        return answer
    numeric = [i for i in (0, 1) if any(row[i] is not None for row in rows)
               and all(row[i] is None or isinstance(row[i], (int, float)) for row in rows)]
    if len(numeric) == 2 and any("year" == c.lower() for c in columns):
        numeric = [i for i in numeric if columns[i].lower() != "year"]
    if len(numeric) != 1:
        return answer
    m, d = numeric[0], 1 - numeric[0]
    measure = columns[m]
    points = [(row[d], row[m]) for row in rows]
    if any(label is None for label, _ in points) or len({str(label) for label, _ in points}) != count:
        answer["note"] += " Chart omitted because labels are missing or repeated."
        return answer
    answer["chart"] = figure(points, _label(columns[d]), _label(measure))
    low = re.search(r"\b(lowest|least|minimum|smallest|bottom)\b", question, re.I)
    high = re.search(r"\b(highest|most|maximum|largest|top)\b", question, re.I)
    if bool(low) != bool(high):
        value = (min if low else max)(v for _, v in points if v is not None)
        labels = [str(label) for label, v in points if v == value]
        rank = "Lowest" if low else "Highest"
        tied = " (tie)" if len(labels) > 1 else ""
        answer["headline"] = f"{rank} {measure} in the result: {', '.join(labels)}{tied} — {value}."
    elif count == 1:
        answer["headline"] = f"{points[0][0]} — {measure}: {points[0][1]}."
    return answer

"""Profile the entire column before converting any value."""
import math
import re
from datetime import date
from decimal import Decimal

from fastapi import HTTPException


def clean_name(name):
    return re.sub(r"[\W_]+", "_", name.casefold()).strip("_")


def iso_date(value):
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def infer_kind(name, values):
    if not values or re.search(r"(?:^|_)(?:id|code|zip|postal|sku|phone|account)(?:_|$)", name):
        return "text"
    if all(re.fullmatch(r"-?(?:0|[1-9]\d*)(?:\.\d+)?", v) and len(v) <= 32 for v in values):
        if all("." not in v for v in values):
            return "integer" if all(abs(int(v)) <= 2**53-1 for v in values) else "text"
        if all(math.isfinite(float(v)) and Decimal(str(float(v))) == Decimal(v) for v in values):
            return "number"
    return "date" if all(iso_date(v) for v in values) else "text"


def convert(value, kind):
    if value is None:
        return None
    if kind == "integer":
        return int(value)
    if kind == "number":
        return float(value)
    return value


def prepare(headers, raw):
    columns = [clean_name(h) for h in headers]
    if not all(columns) or len(set(columns)) != len(columns):
        raise HTTPException(422, "Column names become empty or identical after normalization. Rename them before importing.")
    rows = [[(v.strip() or None) if v is not None else None for v in row] for row in raw]
    kinds = []
    for i, col in enumerate(columns):
        values = {row[i] for row in rows if row[i] is not None}
        kind = infer_kind(col, values)
        kinds.append(kind)
        for row in rows:
            row[i] = convert(row[i], kind)
    return columns, kinds, rows


def completeness(missing, cells):
    return round(100 * (cells - missing) / cells, 1) if cells else 0


def status_group(value):
    status = str(value).casefold() if value is not None else ""
    return status if status in {"active", "closed"} else ("other" if status else "missing status")


RENTAL_TERM = "completed rental duration end date"
RENTAL_RULE = ("An active rental may have a NULL end_date. For completed rental duration, "
               "use closed rentals (case-insensitive) with valid start_date and end_date. "
               "Report the average elapsed days and how many closed rentals were excluded for unavailable dates.")


def audit(headers, columns, kinds, rows):
    seen = set()
    missing_counts = [0] * len(headers)
    unique_missing = [0] * len(headers)
    by_status = {}
    rental = {"end_date", "status"}.issubset(columns)
    if rental:
        end, status = columns.index("end_date"), columns.index("status")
    groups = [{"label": label, "count": 0, "records": []}
              for label in ("Missing values", "Duplicate copies after cleaning")]
    for number, row in enumerate(rows, 1):
        key = tuple(row)
        duplicate = key in seen
        if rental and row[end] is None:
            group = by_status.setdefault(status_group(row[status]), {"count": 0, "unique_count": 0, "records": []})
            group["count"] += 1
            group["unique_count"] += not duplicate
            if len(group["records"]) < 10:
                group["records"].append({"number": number, "values": row})
        for i, value in enumerate(row):
            unique_missing[i] += value is None and not duplicate
            missing_counts[i] += value is None
        for flag, group in zip((None in row, key in seen), groups):
            if flag:
                group["count"] += 1
                if len(group["records"]) < 10:
                    group["records"].append({"number": number, "values": row})
        seen.add(key)
    missing = sum(missing_counts)
    return {
        "raw_rows": len(rows), "raw_cols": len(headers), "review_columns": columns,
        "column_types": dict(zip(columns, kinds)), "preview": rows[:5],
        "end_date_by_status": by_status,
        "header_changes": dict(zip(headers, columns)),
        "messy_columns": [h for h,c in zip(headers, columns) if h != c],
        "health_score": completeness(missing, len(rows)*len(headers)),
        "total_missing": missing, "duplicate_count": groups[1]["count"],
        "duplicates_after_cleaning": groups[1]["count"],
        "review": [g for g in groups if g["count"]],
        "missing_by_column": [{"column": headers[i], "missing": count, "kind": kinds[i], "unique_missing": unique_missing[i],
                               "percentage": round(100*count/len(rows), 1)}
                              for i,count in enumerate(missing_counts) if count],
    }


def clean_rows(headers, columns, kinds, rows, replacements, deduplicate):
    if not isinstance(replacements, dict):
        raise HTTPException(422, "Choose replacements by column.")
    fills = {}
    counts = {}
    for header, value in replacements.items():
        if header not in headers or not isinstance(value, str) or not value.strip():
            raise HTTPException(422, f"Invalid replacement for {header}.")
        i = headers.index(header)
        kind = kinds[i]
        value = value.strip()
        supplied = infer_kind("value", {value})
        if kind != "text" and supplied != kind and (kind, supplied) != ("number", "integer"):
            raise HTTPException(422, f"Enter a valid {kind} for {header}.")
        fills[i] = convert(value, kind)
        counts[columns[i]] = 0
    seen = set()
    kept = []
    for row in rows:
        if deduplicate:
            key = tuple(row)
            if key in seen:
                continue
            seen.add(key)
        for i, value in fills.items():
            if row[i] is None:
                row[i] = value
                counts[columns[i]] += 1
        kept.append(row)
    return kept, counts

import re
from dataclasses import dataclass

from fastapi import HTTPException
from backend import observability
from backend.llm import groq_client
from backend.security.provider_policy import planning_context
from backend.services.dataset_match import match_dataset
from backend.services.payment_ranking import payment_plan
from backend.services.answers import counted, present
from backend.services.cleaning import RENTAL_RULE, RENTAL_TERM
from backend.storage.datasets import quoted, table
from backend.services.retrieval import relevant, tokens
from backend.storage import definitions, query_executor


def ask(folder, name, question, allow_hosted, *, model=None):
    with observability.measured(folder) as trace:
        answer = _ask(folder, name, question, allow_hosted, model=model)
        trace["route"] = "sql" if answer["action"] == "answer" else "clarify"
        if answer.get("source") == "schema":
            trace["route"] = "schema"
        return answer


@dataclass(frozen=True)
class GroupCount:
    column: str
    plural_label: str
    count: int
    unit: str
    sql: str


def _group_count(name, fields, question):
    """Match an unfiltered exact count against one unambiguous schema column."""
    dataset_label = re.escape(name.replace("_", " "))
    match = re.fullmatch(
        rf"which ([\w ]+) have exactly ([0-9]{{1,9}}) (rows|records|{dataset_label})(?: each)?\??",
        question.strip(), re.I)
    if not match:
        return None
    label = match[1].casefold().replace(" ", "_")
    candidates = []
    for field in fields:
        plural = field[:-1] + "ies" if field.endswith("y") else field + "s"
        if label in (field, plural):
            candidates.append(field)
    if len(candidates) != 1:
        return None
    column = quoted(candidates[0])
    count = int(match[2])
    sql = (f"SELECT {column}, COUNT(*) AS row_count\nFROM {table(name)}\n"
           f"WHERE {column} IS NOT NULL\nGROUP BY {column}\n"
           f"HAVING COUNT(*) = {count}\nORDER BY {column}")
    return GroupCount(candidates[0], label.replace("_", " "), count, match[3].casefold(), sql)


def _query_answer(folder, name, question, sql, *, group=None, evidence=()):
    observability.stage("sql")
    result = query_executor.execute(folder, name, sql)
    # Some plans apply the requested count in HAVING but return only the labels.
    if group and sql != group.sql and (
        len(result["columns"]) != 2 or result["columns"][0] != group.column
        or any(label is None or value != group.count for label, value in result["rows"])
    ):
        sql = group.sql
        result = query_executor.execute(folder, name, sql)
        evidence = ()
    observability.stage("presentation")
    return {"action": "answer", "sql": sql, "result": result,
            "presentation": present(result, question, group=group),
            "documentation": [note["term"] for note in evidence]}


def _asks_for_columns(question, name):
    text = " ".join(question.casefold().strip(" \t\n?.!").split())
    target = rf"(?:(?:dataset_)?{re.escape(name.casefold())}(?: table| dataset)?|dataset|table)"
    scope = rf"(?: (?:in|of|for|from) (?:(?:this|the|my) )?{target})?"
    request = (r"(?:(?:please )?(?:list|show)(?: me)?|(?:i )?want(?: a list of)?|"
               r"what are|what|which)")
    return re.fullmatch(request + r" (?:all )?(?:the )?(?:columns|column names|fields)"
                        r"(?: (?:are|is) there| are available| are)?"
                        + scope, text) is not None


def _ask(folder, name, question, allow_hosted, *, model=None):
    fields, notes = definitions.context(folder, name)
    payment = payment_plan(folder, name, question)
    if payment:
        if "sql" not in payment:
            return payment
        answer = _query_answer(folder, name, question, payment["sql"])
        answer["presentation"]["note"] = payment["note"]
        return answer
    if _asks_for_columns(question, name):
        rows = list(fields.items())
        return {"action": "answer", "source": "schema", "sql": None, "documentation": [],
                "result": {"columns": ["column_name", "data_type"], "rows": rows, "row_count": len(rows)},
                "presentation": {"headline": f"{name} has {counted(len(rows), 'columns')}.",
                                 "labels": ["Column name", "Data type"], "note": "", "chart": None}}
    dataset_label = re.escape(name.replace("_", " "))
    row_count_question = re.fullmatch(
        rf"how many (rows|records|{dataset_label}) are (?:there(?: in (?:this|the) dataset)?|in (?:this|the) dataset)\s*\??",
        question.strip(), re.I)
    if row_count_question:
        sql = f"SELECT COUNT(*) AS row_count FROM {table(name)}"
        answer = _query_answer(folder, name, question, sql)
        unit = row_count_question[1].casefold()
        amount = counted(answer["result"]["rows"][0][0], unit)
        answer["presentation"].update(headline=f"This dataset contains {amount}.", labels=[unit.capitalize()])
        return answer
    evidence = relevant(question, notes)
    words = tokens(question)
    measures = {column for column, kind in fields.items() if kind in {"integer", "number"}}
    metric_named = any(words & tokens(column) for column in measures)
    defined = any(n["kind"] == "metric" and tokens(n["term"]) <= words for n in evidence)
    ranking = re.search(r"\b(best|worst|performance|performing|leading)\b", question, re.I)
    explicit_measure = words & {"count", "frequency", "frequent", "often"}
    if ranking and not (metric_named or defined or explicit_measure):
        choices = ", ".join(sorted(measures)) or "a count or another calculation"
        return {"action": "clarify", "question": f"Which metric should define performance ({choices}), and should higher or lower values rank first?"}
    # Treat the chart instruction as presentation only for this unfiltered ranking.
    duration_ranking = re.fullmatch(
        r"which product categor(?:y has|ies have) the longest (?:average|mean) "
        r"completed rental duration(?: in days)?[?.!, ]*"
        r"(?:(?:suggest|show|create)(?: a)?(?: bar)? chart[?.! ]*)?",
        " ".join(question.casefold().split()))
    if duration_ranking and {"product_category", "status", "start_date", "end_date"} <= fields.keys():
        approved = any(n["term"] == RENTAL_TERM and n["description"] == RENTAL_RULE for n in notes)
        statuses = "('closed')" if approved else "('closed', 'completed')"
        sql = f"""WITH durations AS (
            SELECT product_category, julianday(end_date) - julianday(start_date) AS days
            FROM {table(name)}
            WHERE lower(trim(status)) IN {statuses} AND product_category IS NOT NULL
        )
        SELECT product_category, AVG(days) AS average_days
        FROM durations WHERE days >= 0
        GROUP BY product_category ORDER BY average_days DESC, product_category"""
        answer = _query_answer(folder, name, question, sql)
        rows = answer["result"]["rows"]
        view = answer["presentation"]
        if rows:
            maximum = rows[0][1]
            leaders = ", ".join(str(label) for label, days in rows if days == maximum)
            view["headline"] = f"Longest average completed rental duration: {leaders} ({maximum:.2f} days)."
        else:
            view["headline"] = "No completed rentals had a recorded category and a usable date range."
        view["note"] = ("Completion status: " + ("closed" if approved else "closed or completed") +
                        ". Duration is the number of days between start and end dates.")
        if approved:
            answer["documentation"] = [RENTAL_TERM]
        return answer
    # An approved, unfiltered duration metric can be computed entirely locally.
    # Questions with additional filters still go through the regular planner.
    duration_question = re.fullmatch(
        r"(?:what(?: is|'s| was) (?:the )?)?(?:average|mean) (?:duration (?:of|for) "
        r"(?:the )?completed rentals|completed rental duration)(?: in days)?[?.!]*",
        question.strip(), re.I)
    if duration_question and any(n["term"] == RENTAL_TERM and n["description"] == RENTAL_RULE for n in notes):
        sql = f"""WITH closed AS (
            SELECT julianday(end_date) - julianday(start_date) AS days
            FROM {table(name)} WHERE lower(status) = 'closed'
        ) SELECT avg(days) AS average_days, count(days) AS included,
                 count(*) - count(days) AS excluded FROM closed"""
        observability.stage("sql")
        result = query_executor.execute(folder, name, sql)
        average, included, excluded = result["rows"][0]
        presentation = present(result, question)
        summary = (f"Average completed rental duration: {average:,.2f} days." if included
                   else "No closed rentals had both usable dates.")
        presentation["headline"] = (f"{summary} Included {included} closed rentals; "
                                    f"excluded {excluded} with missing or unusable dates.")
        return {"action": "answer", "sql": sql, "result": result, "presentation": presentation,
                "documentation": [RENTAL_TERM]}
    group = None if defined else _group_count(name, fields, question)
    match = match_dataset(folder, name, fields, question)
    if match:
        if "sql" in match:
            return _query_answer(folder, name, question, match["sql"])
        return match
    if not allow_hosted:
        if group:
            return _query_answer(folder, name, question, group.sql, group=group)
        raise HTTPException(422, "Approve sending this question and its schema context to Groq.")
    observability.stage("planning")
    try:
        context = planning_context(question, name, fields, evidence)
        proposed = groq_client.plan(context, model=model) if model else groq_client.plan(context)
    except HTTPException as exc:
        if exc.status_code not in (503, 504) or not group:
            raise
        answer = _query_answer(folder, name, question, group.sql, group=group)
        view = answer["presentation"]
        view["note"] = f"{view['note']} Calculated locally. {exc.detail}".strip()
        return answer
    if isinstance(proposed, dict):
        action = proposed.get("action")
        if action == "clarify":
            followup = proposed.get("question")
            if isinstance(followup, str) and 0 < len(followup.strip()) <= 1000:
                return {"action": action, "question": followup.strip()}
        if action == "query":
            sql = proposed.get("sql")
            if isinstance(sql, str) and 0 < len(sql.strip()) <= 16000:
                return _query_answer(folder, name, question, sql, group=group, evidence=evidence)
    raise HTTPException(502, "Groq returned an invalid plan. Please rephrase the question.")

"""Resolve unfiltered customer-payment rankings using the owner's catalog."""
import re

from backend.storage.datasets import datasets, quoted, table

QUESTIONS = {
    "Highest total paid": "Which customer paid the highest total amount?",
    "Largest single payment": "Which customer made the largest single payment?",
}
AMBIGUOUS = re.compile(
    r"(?:which|what|who)(?: is| was)? (?:the )?(?:customer (?:highly paid|paid (?:the )?(?:highest|most))"
    r"|(?:highest[- ]paid|top[- ]paying) customer)"
)


def _payment_history(folder, name, question, minimum):
    catalog = datasets(folder)
    candidates = {}
    for item in catalog:
        fields = item["column_types"]
        status = "payment_status" if "payment_status" in fields else "status"
        if status not in fields:
            continue
        if minimum is not None and "payment_date" in fields:
            candidates[item["table_name"]] = status
        elif minimum is None and {"rental_id", "payment_status"} <= fields.keys() and ({"start_date", "product_category", "monthly_rent"} & fields.keys()):
            candidates[item["table_name"]] = status
    if name not in candidates:
        if candidates:
            return {"action": "clarify", "dataset_mismatch": True,
                    "question": f"You're viewing {name}. Use a dataset with the payment history for this question.",
                    "choices": [{"dataset": target, "question": question, "switch": True, "local": True,
                                 "label": f"Switch to {target} and run"} for target in candidates]}
        message = ("Import payment attempts with a payment_date and payment status." if minimum is not None
                   else "This needs every rental, including rentals with no payments. Import a dataset made "
                        "by left joining rentals to payments on rental_id, preserving every rental and "
                        "naming the payment status column payment_status.")
        return {"action": "clarify", "question": message, "choices": [], "import_dataset": True}
    status = quoted(candidates[name])
    if minimum is None:
        sql = f"""WITH per_rental AS (
            SELECT rental_id FROM {table(name)} WHERE rental_id IS NOT NULL GROUP BY rental_id
            HAVING MAX(CASE WHEN lower(trim({status})) IN ('success','successful','succeeded','paid','completed','settled')
                       THEN 1 ELSE 0 END) = 0
        ) SELECT COUNT(rental_id) AS rentals_without_successful_payment FROM per_rental"""
        return {"sql": sql, "note": "Includes rentals represented in this dataset. Include every rental when preparing the left join."}
    sql = f"""WITH monthly AS (
        SELECT strftime('%Y-%m', payment_date) AS month,
               SUM(CASE WHEN lower(trim({status})) IN ('failed','failure') THEN 1 ELSE 0 END) AS failed_attempts,
               COUNT(*) AS total_attempts FROM {table(name)}
        WHERE strftime('%Y-%m', payment_date) IS NOT NULL GROUP BY 1 HAVING COUNT(*) >= {minimum}
    ), rates AS (SELECT *, 100.0 * failed_attempts / total_attempts AS rate FROM monthly)
    SELECT month, failed_attempts, total_attempts, ROUND(rate, 2) AS failure_percentage FROM rates
    WHERE rate = (SELECT MAX(rate) FROM rates) ORDER BY month"""
    return {"sql": sql, "note": f"Uses payment_date and counts one row per attempt. Includes months with at least {minimum} attempts."}


def payment_plan(folder, name, question):
    text = " ".join(question.lower().strip(" ?.！!").split())
    explicit = next((label for label, q in QUESTIONS.items() if q.lower().rstrip("?") == text), None)
    monthly = re.fullmatch(r"among months with at least ([0-9]{1,9}) payment attempts,? which "
                           r"(?:had|has) the highest failure rate(?:[?. ]+show the month, failed attempts, "
                           r"total attempts, and failure percentage)?", text)
    if monthly:
        return _payment_history(folder, name, question, int(monthly[1]))
    if re.fullmatch(r"how many rentals (?:never received|had no) (?:a )?successful payments?"
                    r"(?:[?. ]+include rentals with only failed attempts and rentals with no payment attempts at all)?", text):
        return _payment_history(folder, name, question, None)
    with_count = re.fullmatch(r"which customer paid the highest total amount across all their rentals"
                              r"[?. ]+include only successful payments and show how many successful "
                              r"payments contributed to the total", text) is not None
    if with_count:
        explicit = "Highest total paid"
    if not explicit and not AMBIGUOUS.fullmatch(text):
        return None

    options = []
    bridges = []
    catalog = datasets(folder)
    for item in catalog:
        fields = item["column_types"]
        amounts = [c for c in ("payment_amount", "amount_paid", "amount", "paid_amount")
                   if fields.get(c) in ("integer", "number")]
        if len(amounts) != 1:
            continue
        dataset = item["table_name"]
        if with_count and not ({"status", "payment_status"} & fields.keys()):
            continue
        if "customer_id" in fields:
            options.append((dataset, amounts[0], fields))
        elif "rental_id" in fields:
            bridges.append(dataset)

    if not options:
        if bridges:
            links = [item["table_name"] for item in catalog
                     if {"rental_id", "customer_id"} <= item["column_types"].keys()]
            source = ", ".join(bridges)
            link = ", ".join(links) if links else "a rental-to-customer mapping"
            message = (f"{source} identifies payments by rental_id. Link it to {link} using rental_id "
                       "and import the combined dataset with customer_id and payment amount to compare customers.")
        else:
            message = "Import a dataset with a customer ID and a numeric payment amount to compare customers."
        return {"action": "clarify", "question": message, "choices": [], "import_dataset": True}

    current = [item for item in options if item[0] == name]
    if not explicit or not current:
        choices = [{"dataset": dataset, "label": label if dataset == name else f"Use {dataset} · {label}",
                    "question": question if with_count else q} for dataset, _, _ in current or options
                   for label, q in QUESTIONS.items() if not explicit or label == explicit]
        message = ("Which payment dataset should I use?" if explicit else
                   "Do you mean the highest total paid across payments or the largest single payment?")
        return {"action": "clarify", "question": message, "choices": choices}

    _, column, fields = current[0]
    amount = quoted(column)
    total = explicit == "Highest total paid"
    metric = "total_paid" if total else "largest_single_payment"
    aggregate = "SUM" if total else "MAX"
    status = next((c for c in ("payment_status", "status") if c in fields), None)
    status_filter = ""
    note = "Includes rows with a customer ID and a recorded payment amount."
    if status:
        status_filter = f" AND lower(trim({quoted(status)})) IN ('success','successful','succeeded','paid','completed','settled')"
        note += f" Included {status} values: success, successful, succeeded, paid, completed, settled."
    count_select = ", COUNT(*) AS successful_payments" if with_count else ""
    count_result = ", successful_payments" if with_count else ""
    sql = f"""WITH ranked AS (
    SELECT customer_id, {aggregate}({amount}) AS {metric}{count_select}
    FROM {table(name)}
    WHERE customer_id IS NOT NULL AND {amount} IS NOT NULL{status_filter}
    GROUP BY customer_id
)
SELECT customer_id, {metric}{count_result} FROM ranked
WHERE {metric} = (SELECT MAX({metric}) FROM ranked)
ORDER BY customer_id"""
    return {"sql": sql, "note": note}

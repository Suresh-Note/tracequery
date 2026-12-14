"""Match explicit fields and simple grouped counts against the owner's catalog."""
import re

from backend.storage.datasets import datasets, quoted, table


def words(value):
    return " ".join(re.findall(r"[a-z0-9]+", value.lower()))


def singular(word):
    if word.endswith("ies"):
        return word[:-3] + "y"
    return word[:-1] if word.endswith("s") and not word.endswith("ss") else word


def form(value):
    return " ".join(singular(w) for w in words(value).split())


COUNT = re.compile(r"(?:(?:show|give|list) (?:me )?(?:the )?)?(?:count (?:of )?([a-z ]+?)|"
                   r"(?:number of )?([a-z ]+?) counts?|how many ([a-z ]+?)(?: are there)?) "
                   r"(?:by|per|for each) ([a-z ]+)")


def match_dataset(folder, name, fields, question):
    text = words(question)
    simple = re.sub(r" (?:and )?(?:sort|order)(?: the counts)? (?:from )?highest to lowest$", "", text)
    grouped = COUNT.fullmatch(simple)
    if grouped and re.search(r"\b(and|where|with|without|in|since|before|after|during|sort|last|this|only)\b", simple):
        grouped = None
    catalog = datasets(folder)
    if grouped:
        entity = form(next(v for v in grouped.groups()[:3] if v))
        dimension = form(grouped[4])
        def group_field(item):
            columns = item["column_types"]
            entity_matches = (entity in {"row", "record"} or entity == form(item["table_name"])
                              or entity.replace(" ", "_") + "_id" in columns)
            if entity_matches:
                return next((c for c in columns if form(c) == dimension), None)
        candidates = [(item["table_name"], group_field(item)) for item in catalog]
        matches = [(dataset, col) for dataset, col in candidates if col]
        for dataset, col in matches:
            if dataset == name:
                identifier = quoted(col)
                return {"sql": f"SELECT {identifier}, COUNT(*) AS record_count FROM {table(name)} "
                               f"GROUP BY {identifier} ORDER BY record_count DESC, {identifier}"}
        needed = f"{entity} records grouped by {dimension}"
    else:
        # Use explicit compound column names to avoid redirecting on generic words.
        terms = " " + form(question) + " "
        required = {form(c) for item in catalog for c in item["column_types"]
                    if "_" in c and " " + form(c) + " " in terms}
        if not required or required <= {form(c) for c in fields}:
            return None
        matches = [(item["table_name"], None) for item in catalog
                   if required <= {form(c) for c in item["column_types"]}]
        needed = ", ".join(sorted(required))
    if not matches:
        return {"action": "clarify", "question": f"I couldn’t find an uploaded dataset with {needed}. "
                "Import a dataset with those fields or edit your question.", "choices": [], "import_dataset": True}
    names = ", ".join(dataset for dataset, _ in matches)
    return {"action": "clarify", "question": f"You’re viewing {name}. For {needed}, use {names}.",
            "dataset_mismatch": True, "choices": [
                {"dataset": dataset, "question": question, "switch": True, "local": bool(grouped),
                 "label": f"Switch to {dataset}" + (" and run" if grouped else "")}
                for dataset, _ in matches]}

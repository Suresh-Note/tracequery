"""The complete allowlist of dataset context that can enter the hosted prompt."""


def planning_context(question, name, fields, notes):
    return {
        "question": question,
        "sqlite_table": "dataset_" + name,
        "columns": [{"name": column, "type": kind} for column, kind in fields.items()],
        "approved_documentation": [
            {key: note[key] for key in ("kind", "term", "description")} for note in notes
        ],
    }

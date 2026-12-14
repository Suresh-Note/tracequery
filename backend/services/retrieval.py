"""Retrieve documentation by explicit term overlap within one dataset."""
import re


def tokens(text):
    return set(re.findall(r"[^\W_]+", text.casefold()))


def relevant(question, notes):
    words = tokens(question)
    ranked = []
    for note in notes:
        term = tokens(note["term"])
        overlap = words & term
        if overlap:
            score = (term <= words, len(overlap) / len(term), len(overlap))
            ranked.append((score, note))
    ranked.sort(key=lambda pair: pair[0], reverse=True)
    return [note for _, note in ranked[:4]]

"""Plotly templates for a single category or time dimension and one measure."""
from datetime import date
from html import escape
import re


def period(value, column):
    label = str(value)
    if re.fullmatch(r"\d{4}", label) and "year" in column.lower():
        label += "-01-01"
    elif re.fullmatch(r"\d{4}-\d{2}", label):
        label += "-01"
    try:
        return date.fromisoformat(label) if re.fullmatch(r"\d{4}-\d{2}-\d{2}", label) else None
    except ValueError:
        return None


def figure(points, dimension, measure):
    dates = [period(label, dimension) for label, _ in points]
    trend = all(dates) and len(points) > 1
    if trend:
        points = [point for _, point in sorted(zip(dates, points), key=lambda pair: pair[0])]
    trace = {"type": "scatter" if trend else "bar",
             "x": [escape(str(label)) for label, _ in points],
             "y": [value for _, value in points], "name": escape(measure)}
    if trend:
        trace.update(mode="lines+markers", connectgaps=False, line={"color": "#655aca"})
    else:
        trace.update(marker={"color": "#655aca"})
        if len(points) <= 10:
            trace.update(texttemplate="%{y:,}", textposition="auto")
    return {"data": [trace], "layout": {
        "autosize": True, "height": 275, "margin": {"t": 18, "b": 54, "l": 52, "r": 16},
        "bargap": 0.42, "font": {"family": "Segoe UI, sans-serif", "size": 12},
        "xaxis": {"type": "date" if trend else "category",
                  "automargin": True, "title": {"text": escape(dimension)}},
        "yaxis": {"automargin": True, "gridcolor": "rgba(130,135,162,0.22)",
                  "title": {"text": escape(measure)}}}}

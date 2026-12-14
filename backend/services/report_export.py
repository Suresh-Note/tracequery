"""Standalone, printable report. All user-controlled content is escaped."""
import json
from html import escape

from plotly.offline import get_plotlyjs


def cell(value):
    return escape(str(value)) if value is not None else "—"


def render_html(report):
    answer = report["payload"]
    view, result = answer["presentation"], answer["result"]
    chart = ""
    if view["chart"]:
        # Keep serialized labels inside the script even if the dataset contains HTML.
        spec = json.dumps(view["chart"], ensure_ascii=True).replace("<", r"\u003c")
        chart = (f'<section><h2>Chart</h2><div id="figure"></div><script>{get_plotlyjs()}</script>'
                 f'<script>const spec={spec};Plotly.newPlot("figure",spec.data,spec.layout,'
                 '{responsive:true,displaylogo:false});</script></section>')
    labels = view.get("labels", result["columns"])
    sql_section = (f"<section><h2>Executed SQL</h2><pre>{cell(answer['sql'])}</pre></section>"
                   if answer.get("sql") else "")
    headings = "".join(f'<th scope="col">{cell(c)}</th>' for c in labels)
    body = "".join("<tr>" + "".join(f"<td>{cell(v)}</td>" for v in row) + "</tr>"
                   for row in result["rows"])
    table = (f'<div class="scroll"><table><thead><tr>{headings}</tr></thead><tbody>{body}</tbody></table></div>'
             if body else "<p>No matching rows.</p>")
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{cell(report['title'])} | TraceQuery</title><style>
*{{box-sizing:border-box}}body{{margin:0;background:#eff4f5;color:#172e36;font:16px/1.55 system-ui,sans-serif}}
main{{max-width:960px;margin:2rem auto;background:white;padding:clamp(1rem,5vw,4rem);border-top:6px solid #16776d}}
header{{border-bottom:1px solid #ccd8da;padding-bottom:1rem}}h1{{font-size:clamp(1.6rem,4vw,2.7rem);line-height:1.18}}
h2{{font-size:1.15rem}}section{{margin:2rem 0}}.finding{{border-left:4px solid #16776d;background:#edf7f5;padding:1rem}}
.scroll{{overflow:auto}}table{{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}}
th,td{{text-align:left;padding:.55rem;border-bottom:1px solid #d4dfe1}}th{{background:#edf3f4}}
pre{{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f6f7;padding:1rem}}
@media print{{body,main{{background:white;margin:0;padding:0}}.scroll{{overflow:visible}}td,th{{overflow-wrap:anywhere}}tr{{break-inside:avoid}}}}
</style></head><body><main><header><strong>TraceQuery · Analytics report</strong>
<h1>{cell(report['title'])}</h1><p>Dataset <b>{cell(report['table_name'])}</b> · Saved {cell(report['created_at'])}</p>
</header><section class="finding"><h2>Answer</h2>{cell(view['headline'])}</section>{chart}
<section><h2>Results ({result['row_count']})</h2><p>{cell(view['note'])}</p>{table}</section>
{sql_section}</main></body></html>"""

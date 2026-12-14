# TraceQuery analyst evaluations

Run these commands from the project root with its virtual environment active.

```powershell
python -m backend.evals.run_evals run --mode replay --version candidate --out candidate.json
python -m backend.evals.run_evals compare backend/evals/baseline.json candidate.json
python -m backend.evals.run_evals run --mode live --version candidate --out live-candidate.json
```

Replay supplies a reference query at the provider boundary. It tests routing, SQLite execution and presentation. Live mode sends each eligible synthetic question and the fixture schema to Groq and scores the returned plan. Set `GROQ_MODEL` in the process environment to evaluate a different model. Each run uses an isolated temporary database. Keep separate result files per version.

| Score | What passes |
|---|---|
| SQL result | All expected cells and rows match the hand-checked fixture, including ordering for the sorted breakdown. |
| Clarification and routing | Each clear question gets an answer. Each ambiguous question gets a follow-up about the missing metric. |
| Final answer | The headline contains the expected benchmark facts, including both date endpoints or the leader and amount. This is a deterministic fact-presence check. Contradictory extra prose needs human review. |

Comparisons show per-question score changes, route and status. Compare runs in the same mode against the same fixture and rubric. A replay pass measures the application with supplied SQL. Use live results to assess generated SQL. Provider errors count as failures for clear cases.

The live analyst writes one operational event per attempt in the account workspace's `analytics_metrics.sqlite3`, table `requests`. Events include UTC time, route, stage, status, latency in milliseconds, model identifier, provider fingerprint and input/output tokens when reported. Missing provider measurements are null. Questions, SQL, exceptions, prompts and result rows are excluded from this store. Report history separately retains the answers the user can reopen.

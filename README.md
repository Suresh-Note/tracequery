# TraceQuery

TraceQuery lets you ask questions about a spreadsheet in plain English. Upload a CSV or Excel file, review the data, and ask a question such as “Which region had the highest sales in March?” You can see the numbers behind the answer, inspect the query that calculated them, and reopen the answer later as a report.

## Architecture

When you use TraceQuery on your computer, the page in your browser talks to a Python server on the same machine. The server imports your spreadsheet and uses SQLite, a database stored in local files, to calculate answers.

| Part | What it does | Where to find it |
| --- | --- | --- |
| Browser app (React) | Shows the import preview, takes your questions, and displays answers as tables and, when appropriate, charts. | [Frontend](frontend/src) |
| Python server (FastAPI) | Checks which account is signed in, applies your cleaning choices, and selects how to answer each question. | [API routes](backend/routes) and [analysis services](backend/services) |
| Local database (SQLite) | Stores each account’s datasets and saved reports. When an answer needs SQL, the server runs a read-only query on the selected dataset. | [Storage](backend/storage) |
| Optional online service (Groq) | With your permission, uses the question, table and column details, and relevant approved notes to suggest a query or ask for clarification. | [Groq client](backend/llm/groq_client.py) |

## Workflow diagram

The sample sales file illustrates two paths. TraceQuery can count the orders itself. For the March sales question, Groq can suggest how to group the orders by region. SQLite calculates the result in both cases.

```mermaid
flowchart TD
    accTitle: From the sales spreadsheet to a saved answer
    accDescr: After import, the app can count orders locally or ask Groq to plan a regional sales query with permission. Both queries run locally and produce a saved report.
    upload["Upload sales.csv"] --> review["Review the preview and cleaning options"]
    review --> save["Save the dataset in SQLite"]
    save --> ask{"What would you like to know?"}
    ask -->|How many records?| count["TraceQuery builds a count query"]
    ask -->|Which region led March sales?| groq["With your permission, Groq suggests a query"]
    count --> run["Run the read-only query locally"]
    groq --> run
    run --> answer["Save the report and show the answer"]
```

## Run TraceQuery on your computer

Install **Python 3.13** and **Node.js 24** with npm. The commands below start in the project folder that contains `README.md` and `requirements.txt`. You can try the sample walkthrough without an API key.

### Windows

Open PowerShell in the project folder. Run these commands once to install the Python and web app dependencies.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend
npm.cmd ci
cd ..
```

Start the app with the launcher. You can also double-click this file the next time you use TraceQuery.

```powershell
.\start_tracequery.bat
```

The launcher opens the app in your browser. Keep both server windows open while you work. If you need to reopen the page, visit [TraceQuery on your computer](http://localhost:5174).

<details>
<summary>macOS and Linux setup</summary>

In a terminal, install the dependencies once from the project folder.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cd frontend
npm ci
cd ..
```

Start the Python server in that terminal.

```sh
.venv/bin/python -m uvicorn backend.api:app --host 127.0.0.1 --port 8002
```

Open a second terminal in the project folder and start the web app.

```sh
cd frontend
npm run dev -- --host localhost --port 5174 --strictPort
```

Keep both terminals open and visit [TraceQuery on your computer](http://localhost:5174). Press Ctrl+C in each terminal to stop the app.

</details>

## Try your first question

The project includes a small sales spreadsheet with eight orders. Use it to check your setup from import to answer.

1. On the sign-in screen, choose **Create an account** and enter your email and a password.
2. Open **Import data** and choose the included [sales.csv](backend/tests/fixtures/sales.csv).
3. Review the preview. Keep the default cleaning options and click **Clean & Ingest Data** to save the spreadsheet as a dataset called `sales`.
4. Click **Explore dataset**. Choose **How many records are there?** and press Enter. You should see **“This dataset contains 8 records.”**
5. Expand **View executed SQL** to see how TraceQuery counted the rows. Open **Saved reports** to revisit the answer or download it as an HTML file.

## Ask more detailed questions with Groq

TraceQuery answers some questions locally, including the record count above. For a question that needs a generated query, you can use a large language model (LLM) hosted by Groq to turn your question into SQL.

1. Open or create `.env` in the project folder, next to `README.md`. Set the following entry to your own Groq API key.

   ```dotenv
   GROQ_API_KEY=your_groq_api_key_here
   ```

2. In **Ask a question**, select the `sales` dataset and check **Share this question and its schema context with Groq**. Groq receives the question, the table and column names, the column types, and any matching approved notes. The spreadsheet rows stay on your computer, where TraceQuery runs the query.
3. Ask **“Which region had the highest sales in March 2025?”** In the sample file, South has two March orders worth 40 and 60 INR, for a total of **100 INR**.

## Use your own spreadsheet

- Give each column a unique name in the first row. TraceQuery accepts `.csv` and `.xlsx` files up to 25 MiB, with up to 250,000 data rows and 250 columns.
- For Excel, put the data on the first worksheet. If it contains formulas, paste their calculated values into a copy before uploading.
- On the import review screen, choose whether to remove identical rows or fill empty cells. After saving, use **Download cleaned CSV** to keep a copy of the result.
- If you already know SQL, open **SQL editor** under **Ask a question** to run a read-only query directly against the selected dataset.

## LLM operations (LLMOps)

After asking a question, open **Analyst quality → Your analyst requests**. This is where you can see how the analyst runs in your account, including requests it answered locally.

| What you want to know | Where to look |
| --- | --- |
| How often does the analyst need more detail or encounter an error? | **Requests**, **Clarifications**, and **Failures** show the counts for your account. |
| How long does an answer take? | **Average latency (ms)** measures the average time the backend spent handling an analyst request. |
| How much text did the language model process or generate? | **Reported input tokens** and **Reported output tokens** show the totals Groq supplied. A token is a piece of text the model processes. |

You can choose a model in **Ask a question** or set the default with `GROQ_MODEL` in `.env`. For troubleshooting, each account’s `analytics_metrics.sqlite3` records the request time, processing stage, outcome, and model details when available. The question and answer are available in **Saved reports** after a successful request.

## LLM evaluation

Open **Analyst quality → Sales benchmark** to see how saved live runs performed on the same sample sales data. The benchmark includes ten questions with known answers and two deliberately ambiguous questions. Each score counts the cases that passed out of the cases where that check applies.

| Score | What a pass means |
| --- | --- |
| SQL result | The query returns the expected rows and values, in the expected order. |
| Routing | The analyst answers a clear question. For “Which region performed best?”, it asks which measure defines “best.” |
| Headline facts | The answer summary contains the expected facts. For the March sales leader, the check looks for both **South** and **100**. |

**Replay** runs the questions offline using reference SQL to check how TraceQuery handles the question, executes the query, and presents the result. **Live** sends eligible sample questions and their table details to Groq to test the model’s own query plans. Live evaluation requires a Groq API key.

To see what changed between two versions, compare the included replay runs. Run this from the project folder after setup.

```powershell
.\.venv\Scripts\python.exe -m backend.evals.run_evals compare backend/evals/baseline.json backend/evals/current.json
```

On macOS or Linux, use `.venv/bin/python` in place of `.\.venv\Scripts\python.exe`. The comparison shows which questions changed score. To run a new replay or live evaluation, follow the [evaluation guide](backend/evals/README.md).

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The Windows launcher says the Python environment or frontend dependencies are missing. | Run the one-time Windows setup commands from the folder containing `start_tracequery.bat`, then launch it again. |
| The page opens but sign-in cannot connect. | Open the [backend health check](http://127.0.0.1:8002/api/health). A running server returns `"status":"ok"`. If the check fails, look at the backend terminal for the startup error. |
| The analyst asks for a key or permission to use Groq. | Check the `GROQ_API_KEY` entry in the project’s `.env` file and the sharing checkbox below the question box. |

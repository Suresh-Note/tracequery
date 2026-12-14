import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronDown, Database, LoaderCircle } from "lucide-react";
import { api } from "../api";

import AnswerResult from "./AnswerResult";
import DownloadReportButton from "./DownloadReportButton";

const modelLabels = {
  "openai/gpt-oss-120b": "OpenAI GPT-OSS 120B",
  "qwen/qwen3.8-27b": "Qwen 3.8 27B",
};
const modelPreference = "tracequery-analyst-model";

export default function Analyst({ name, handoff, selectDataset }) {
  const [question, setQuestion] = useState(handoff?.draft || "");
  const [allow, setAllow] = useState(false);
  const [model, setModel] = useState("");
  const [models, setModels] = useState([]);
  const [modelError, setModelError] = useState(false);
  const [modelAttempt, setModelAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.analystModels().then(config => {
      if (!active) return;
      const saved = localStorage.getItem(modelPreference);
      setModel(config.models.includes(saved) ? saved : config.default);
      setModels(config.models);
    }).catch(() => { if (active) setModelError(true); });
    return () => { active = false; };
  }, [modelAttempt]);
  const [turns, setTurns] = useState(handoff?.turn ? [handoff.turn] : []);
  const [pending, setPending] = useState("");
  const composer = useRef(null);
  const latest = useRef(null);
  useEffect(() => { latest.current?.scrollIntoView?.({block: "nearest"}); }, [turns, pending]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(event) {
    event.preventDefault();
    await submitQuestion(question.trim());
  }

  async function submitQuestion(prompt, choiceDataset, switchView = false) {
    if (!prompt || busy || (allow && !model && !choiceDataset)) return;
    setError(""); setPending(prompt); setQuestion(""); setBusy(true);
    try {
      const dataset = choiceDataset || name;
      const share = allow && !choiceDataset;
      const reply = await api.askDataset(dataset, prompt, share, share && model ? model : undefined);
      if (switchView && selectDataset) {
        selectDataset(dataset, {turn: { prompt, reply, dataset }, draft: reply.action === "clarify" ? prompt : ""});
        return;
      }
      setTurns(previous => [...previous, { prompt, reply, dataset }]);
      if (reply.action === "clarify" && !reply.choices) setQuestion(prompt);
    } catch (e) { setError(e.message); setQuestion(prompt); }
    finally { setBusy(false); setPending(""); }

  }

  return <section className="analyst-panel" aria-label={`Ask about ${name}`}>
    {turns.length === 0 && !pending && <div className="ask-intro">
      <h2>What would you like to explore?</h2>
      <div className="starter-prompts">{["How many records are there?", "Show the first five records."].map(prompt =>
        <button type="button" key={prompt} onClick={() => { setQuestion(prompt); composer.current?.focus(); }}>{prompt}</button>)}</div>
    </div>}
    <div className="ask-thread">{turns.map(({prompt, reply, dataset}, index) =>
      <article key={index} className="thread-turn" ref={index === turns.length - 1 && !pending ? latest : null}>
        <p className="user-message">{prompt}</p>
        {reply.action === "clarify" ? <div><p role="status">{reply.question}{!reply.choices && " Edit your question below to clarify."}</p>
          {reply.choices?.length > 0 && index === turns.length - 1 && <div className="starter-prompts">
            {reply.choices.map(choice => <button key={choice.label} type="button" disabled={busy}
              onClick={() => choice.switch && !choice.local ? selectDataset(choice.dataset, {draft: choice.question}) : submitQuestion(choice.question, choice.dataset, choice.switch)}>{choice.label}</button>)}
            {reply.dataset_mismatch && <button type="button" disabled={busy} onClick={() => {
              setQuestion(prompt); setTurns(previous => previous.map((turn, i) => i === index ?
                {...turn, reply: {...turn.reply, choices: []}} : turn)); composer.current?.focus();
            }}>Stay on {name}</button>}
          </div>}
          {reply.import_dataset && <a href="/import">Import a dataset</a>}</div> :
          <>{dataset !== name && <p>Dataset: <strong>{dataset}</strong></p>}<AnswerResult reply={reply} />{reply.report_id && <div className="answer-actions">
            <a href="/history">Saved report</a><DownloadReportButton reportId={reply.report_id} />
          </div>}</>}
      </article>)}
      {pending && <div ref={latest}><p className="user-message">{pending}</p><p role="status">Analyzing…</p></div>}
    </div>
    {error && <p role="alert">{error}</p>}
    <form className="question-composer" onSubmit={ask}>
      <textarea ref={composer} aria-label="Business question" placeholder="Ask a question about your data"
        rows={2} required disabled={busy} maxLength={2000} value={question} onChange={e => setQuestion(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault(); e.currentTarget.form.requestSubmit();
        } }} />
      <div className="composer-tools">
        <span className="composer-dataset" title={name}><Database size={15} />{name}</span>
        <div className="composer-model">
          <select aria-label="Groq model" title="Choose Groq model" value={model} disabled={busy || !models.length} onChange={e => {
            setModel(e.target.value);
            localStorage.setItem(modelPreference, e.target.value);
          }}>
            {!models.length && <option value="">{modelError ? "Models unavailable" : "Loading models…"}</option>}
            {models.map(id => <option key={id} value={id}>{modelLabels[id] || id}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </div>
        <button type="submit" className="send-question" aria-label="Ask analyst" title="Send question"
          disabled={!question.trim() || busy || (allow && !model)}>{pending ? <LoaderCircle size={19} /> : <ArrowUp size={19} />}</button>
      </div>
    </form>
      {modelError && <button type="button" className="btn-outline" onClick={() => {
        setModelError(false);
        setModelAttempt(attempt => attempt + 1);
      }}>Retry loading models</button>}
    <div className="analyst-consent">
      <label><input type="checkbox" checked={allow} disabled={busy} onChange={e => setAllow(e.target.checked)} />
        Share this question and its schema context with Groq</label>
      <p>Includes table and column names, types, and matching approved notes. Values typed into questions or notes may be sent. Dataset rows and chat history stay local.</p>
    </div>
  </section>;
}

"use client";

import { useEffect, useState } from "react";

async function post(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const usd = (n) => `$${n.toFixed(6)}`;

export default function Home() {
  const [workspace, setWorkspace] = useState("");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("pasted text");
  const [content, setContent] = useState("");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  // A random per-browser id keeps one visitor's text out of another's results.
  useEffect(() => {
    let id;
    try {
      id = localStorage.getItem("workspace");
    } catch {}
    id ||= crypto.randomUUID();
    try {
      localStorage.setItem("workspace", id);
    } catch {}
    setWorkspace(id);
  }, []);

  async function run(kind, fn) {
    setBusy(kind);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  const save = (e) => {
    e.preventDefault();
    run("save", async () => {
      setSaved(null);
      setResult(null);
      setSaved(await post("/api/ingest", { workspace, title, source, text: content }));
    });
  };

  const ask = (e) => {
    e.preventDefault();
    run("ask", async () => {
      setResult(null);
      setResult(await post("/api/query", { workspace, query }));
    });
  };

  async function upload(e) {
    const file = e.target.files[0];
    if (!file) return;
    setContent(await file.text());
    setSource(file.name);
    setTitle(file.name.replace(/\.[^.]+$/, ""));
  }

  const answerParts = result?.answer.split(/(\[\d+\])/g) ?? [];

  return (
    <main>
      <h1>Mini RAG</h1>
      <p className="muted">Add text, ask a question, check the cited sources. Do not paste private data.</p>

      <form onSubmit={save}>
        <h2>1. Add text</h2>
        <input aria-label="Title" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea aria-label="Text" rows={9} maxLength={50000} placeholder="Paste text here" value={content}
          onChange={(e) => setContent(e.target.value)} />
        <label className="muted">
          Or load a .txt / .md file: <input type="file" accept=".txt,.md" onChange={upload} />
        </label>
        <button disabled={!workspace || !!busy || !content.trim()}>{busy === "save" ? "Saving..." : "Save text"}</button>
        {saved && (
          <p className="muted" role="status">
            Saved {saved.chunks} chunk(s) in {saved.ms} ms, about {saved.tokens} tokens, est. {usd(saved.cost)}
          </p>
        )}
      </form>

      <form onSubmit={ask}>
        <h2>2. Ask a question</h2>
        <input aria-label="Question" placeholder="What do you want to know?" maxLength={1000} value={query}
          onChange={(e) => setQuery(e.target.value)} />
        <button disabled={!workspace || !!busy || !query.trim()}>{busy === "ask" ? "Thinking..." : "Ask"}</button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      {result && (
        <section>
          <h2>Answer</h2>
          <p className="answer">
            {answerParts.map((part, i) =>
              /^\[\d+\]$/.test(part) ? <a key={i} href={`#source-${part.slice(1, -1)}`}>{part}</a> : part,
            )}
          </p>
          <p className="muted">
            {Object.entries(result.timings).map(([k, v]) => `${k} ${v} ms`).join(" · ")}
            <br />
            Tokens: embed ~{result.tokens.embed}, LLM in {result.tokens.llmInput}, out {result.tokens.llmOutput} · est. cost {usd(result.cost)}
            <br />
            Retrieved {result.retrieved} chunk(s), kept {result.sources.length} after reranking
          </p>
          {result.sources.length > 0 && <h2>{result.noAnswer ? "Closest passages" : "Sources"}</h2>}
          {result.sources.map((s) => (
            <article key={s.n} id={`source-${s.n}`}>
              <strong>[{s.n}] {s.title}</strong>
              <p className="muted">
                {s.source} · {s.section} · chunk {s.position + 1} · retrieval rank {s.retrievalRank} · rerank score {s.score.toFixed(3)}
                {result.cited.includes(s.n) ? " · cited" : ""}
              </p>
              <p className="snippet">{s.text}</p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}

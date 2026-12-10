# Mini RAG

Paste text, ask a question, get an answer with inline citations.

- **Live URL:** https://mini-rag-sooty.vercel.app/
- **Resume:** https://drive.google.com/file/d/1NozoKeJtwP-MnnmRtfBIRwzY6mIqOWYd/view?usp=drive_link

## Architecture

```mermaid
flowchart LR
  UI[Browser] -->|text| I["/api/ingest"]
  I --> C[Chunk] --> E1[Gemini embeddings] --> Q[(Supabase pgvector)]
  UI -->|question| A["/api/query"]
  A --> E2[Gemini embeddings] --> R["Supabase pgvector MMR top 10"]
  Q --- R
  R --> RR["Cohere rerank top 4"] --> L[Gemini LLM] -->|answer + citations| UI
```

All provider calls happen in server routes. API keys never reach the browser.

## Providers
| Part | Choice |
|---|---|
| App and hosting | Next.js on Vercel |
| Vector DB | Supabase (Postgres + pgvector) |
| Embeddings | `gemini-embedding-2` |
| Reranker | Cohere `rerank-v5.0-fast` |
| LLM | Gemini `gemini-3.1-flash-lite` (Groq optional via `LLM_PROVIDER=groq`) |

## Index configuration
- **Setup:** run `supabase/setup.sql` once in the Supabase SQL editor
- **Table:** `rag_chunks`, column `embedding vector(768)`, cosine distance, HNSW index
- **Columns:** `id, workspace, doc_id, position, title, source, section, text, char_start, char_end, embedding`
- **Isolation:** each visitor has a random `workspace` id; searches filter on it. Row Level Security is on with no public policies; only the server key can read or write.
- **Upsert strategy:** `doc_id` is a hash of source and title; `id` is `doc_id#position`. Chunks are embedded first, then the document's old rows are deleted and the new ones upserted (`on_conflict=id`). Re-saving a document does not duplicate it.

## Chunking
About 800 tokens (3,200 characters) with about 100 tokens (12.5%) overlap. Tokens are estimated at 4 characters each. Breaks prefer paragraph, line, sentence, then word boundaries. `section` is the latest Markdown heading at the chunk's start.

## Retrieval, reranking, answering
- Postgres returns the 30 nearest chunks (`match_chunks` function); MMR (written in `lib/mmr.js`, since pgvector has no built-in MMR) keeps 10, diversity 0.3
- Rerank: keep top 4 with score of at least `MIN_RERANK_SCORE` (0.1)
- LLM: temperature 0.1, cites `[n]`; citation numbers with no matching source are removed
- No answer: returned if nothing is retrieved, nothing passes the threshold, or the model finds no support

## Quick start
Requires Node 20.9 or later.

```bash
npm install
cp .env.example .env.local   # fill in your keys
npm run dev                  # http://localhost:3000
npm test
```

## Deploy (Vercel)
1. Push this folder to a public GitHub repository.
2. In Vercel, import the repository.
3. Add the variables from `.env.example` under Environment Variables.
4. (Before first use) run `supabase/setup.sql` in your Supabase project.
4. Deploy, then open the URL and check the browser console.

## Evaluation
Gold set: `eval/gold.json` (4 answerable questions and 1 unanswerable) over `eval/sample.md`.

```bash
npm run eval -- https://your-app.vercel.app
```
**Results (run locally against the sample document):**

| # | Question | Result |
|---|---|---|
| 1 | How long is the loan period? | Pass (21 days) |
| 2 | What do non-residents pay for membership? | Pass (25 dollars) |
| 3 | What is the maximum late fee for one book? | Pass (6 dollars) |
| 4 | Which day of the week is the library closed? | Pass (Monday) |
| 5 | Does the library offer a 3D printing service? (not in the text) | Pass (correctly says no answer) |

- Success rate: 5/5
- Recall@4: 4/4 (the correct passage was in the top 4 for every answerable question)
- Precision of returned chunks: 1.00

**Caveat:** the sample document is tiny and fits in one chunk, so these numbers show the pipeline works end to end but say little about retrieval quality on large documents. A real evaluation would use a longer corpus and more questions.

The sample document is small and fits in one chunk, so recall and precision say little about retrieval quality. Treat the success rate as a smoke test.

## Remarks
**Limits** 
- Cohere trial keys: 10 rerank requests per minute, 1,000 calls per month
- Gemini free tier: per-minute and per-day request caps that depend on your project; Groq (optional) has similar caps
- Input is capped at 50,000 characters per save

**Trade-offs**
- The workspace ID separates visitors' data but is not authentication
- No app-level rate limiting, and stored text is never expired
- Token counts for embeddings are estimates; costs use configurable rates and are rough
- Delete then upsert is not atomic
- Supabase free projects pause after about a week of inactivity and must be resumed from the dashboard
- Only `.txt` and `.md` uploads

**Next steps:** authentication and rate limiting, data expiry, PDF support, streaming answers, hybrid search, a larger evaluation set.

## Attribution
Built with Next.js. Providers: Supabase, Gemini, Cohere. Code drafted with AI assistance (Claude).

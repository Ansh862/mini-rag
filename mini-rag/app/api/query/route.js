import { config, AppError } from "../../../lib/config.js";
import { estimateTokens } from "../../../lib/chunk.js";
import { embed, asQuery, rerank, generate } from "../../../lib/providers.js";
import { ensureCollection, searchMMR } from "../../../lib/vectorstore.js";
import { parseCitations, NO_ANSWER } from "../../../lib/citations.js";
import { readBody, text, fail } from "../../../lib/http.js";

export const maxDuration = 60;

export async function POST(req) {
  const started = Date.now();
  const timings = {};
  const timed = async (name, fn) => {
    const t = Date.now();
    try {
      return await fn();
    } finally {
      timings[name] = Date.now() - t;
    }
  };

  try {
    const body = await readBody(req);
    const query = text(body.query);
    if (!query) throw new AppError("Type a question first.");
    if (query.length > 1000) throw new AppError("Question is too long (limit 1000 characters).");

    const embedInput = asQuery(query);
    const [vector] = await timed("embed", () => embed([embedInput]));
    const hits = await timed("retrieve", async () => {
      await ensureCollection();
      return searchMMR(body.workspace, vector);
    });

    const tokens = { embed: estimateTokens(embedInput), llmInput: 0, llmOutput: 0 };
    let reranked = [];
    let searches = 0;
    if (hits.length) {
      searches = 1;
      reranked = await timed("rerank", () => rerank(query, hits.map((h) => h.payload.text)));
    }

    const sources = reranked
      .filter((r) => r.relevance_score >= config.minRerankScore)
      .map((r, i) => {
        const p = hits[r.index].payload;
        return {
          n: i + 1,
          title: p.title,
          source: p.source,
          section: p.section,
          position: p.position,
          text: p.text,
          score: r.relevance_score,
          retrievalRank: r.index + 1,
        };
      });

    let answer = NO_ANSWER;
    let cited = [];
    let noAnswer = true;
    if (sources.length) {
      const result = await timed("llm", () => generate(query, sources));
      tokens.llmInput = result.usage.input;
      tokens.llmOutput = result.usage.output;
      noAnswer = result.noAnswer;
      ({ answer, cited } = parseCitations(result.text, sources.length));
    }

    const cost =
      (tokens.embed * config.price.embed +
        tokens.llmInput * config.price.llmIn +
        tokens.llmOutput * config.price.llmOut) / 1e6 +
      searches * config.price.rerank;
    timings.total = Date.now() - started;
    console.log(`[query] retrieved=${hits.length} kept=${sources.length} noAnswer=${noAnswer} ms=${timings.total}`);
    return Response.json({ answer, noAnswer, cited, sources, retrieved: hits.length, timings, tokens, cost });
  } catch (err) {
    return fail("query", err);
  }
}

import { config, AppError } from "../../../lib/config.js";
import { chunkText, estimateTokens } from "../../../lib/chunk.js";
import { embed, asDocument } from "../../../lib/providers.js";
import { ensureCollection, replaceDocument, stableId } from "../../../lib/vectorstore.js";
import { readBody, text, fail } from "../../../lib/http.js";

export const maxDuration = 60;

export async function POST(req) {
  const started = Date.now();
  try {
    const body = await readBody(req);
    const content = text(body.text);
    const title = text(body.title).slice(0, 200) || "Untitled";
    const source = text(body.source).slice(0, 200) || "pasted text";
    if (!content) throw new AppError("Paste some text first.");
    if (content.length > config.maxInputChars) {
      throw new AppError(`Text is too long (limit ${config.maxInputChars} characters).`, 413);
    }

    const chunks = chunkText(content, config);
    const inputs = chunks.map((c) => asDocument(title, c.text));
    // Embed before deleting anything, so a failed call leaves old data intact.
    const vectors = await embed(inputs);
    await ensureCollection();
    const docId = stableId(`${source}|${title}`);
    await replaceDocument(
      body.workspace,
      docId,
      chunks.map((c, i) => ({
        id: `${docId}#${c.position}`,
        vector: vectors[i],
        payload: { ...c, title, source, docId, workspace: body.workspace },
      })),
    );

    const tokens = inputs.reduce((sum, t) => sum + estimateTokens(t), 0);
    const ms = Date.now() - started;
    console.log(`[ingest] chunks=${chunks.length} tokens~${tokens} ms=${ms}`);
    return Response.json({ chunks: chunks.length, tokens, cost: (tokens / 1e6) * config.price.embed, ms });
  } catch (err) {
    return fail("ingest", err);
  }
}

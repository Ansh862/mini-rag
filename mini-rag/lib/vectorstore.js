import { createHash } from "node:crypto";
import { config, env, AppError } from "./config.js";
import { request } from "./providers.js";
import { mmr } from "./mmr.js";

export function stableId(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

const base = () => `${env("SUPABASE_URL").replace(/\/$/, "")}/rest/v1`;

function headers(extra = {}) {
  const key = env("SUPABASE_SERVICE_KEY");
  // Legacy keys are JWTs and go in both headers; new "secret" keys go in apikey only.
  return { apikey: key, ...(key.startsWith("eyJ") && { authorization: `Bearer ${key}` }), ...extra };
}

let ready;
// Checks once that setup.sql has been run.
export function ensureCollection() {
  ready ??= (async () => {
    const res = await request("Supabase", `${base()}/rag_chunks?select=id&limit=1`, {
      method: "GET",
      headers: headers(),
      allow: [404],
    });
    if (res?.code || res?.message) {
      const host = new URL(env("SUPABASE_URL")).host;
      throw new AppError(`Supabase (${host}) replied: ${res.code ?? ""} ${res.message ?? ""} ${res.hint ?? ""}`.trim(), 500);
    }
  })().catch((err) => {
    ready = undefined;
    throw err;
  });
  return ready;
}

const vec = (v) => `[${v.join(",")}]`;

// Replace strategy: delete the document's old chunks, then upsert the new ones.
export async function replaceDocument(workspace, docId, points) {
  const q = `workspace=eq.${encodeURIComponent(workspace)}&doc_id=eq.${encodeURIComponent(docId)}`;
  await request("Supabase", `${base()}/rag_chunks?${q}`, { method: "DELETE", headers: headers() });
  for (let i = 0; i < points.length; i += 50) {
    await request("Supabase", `${base()}/rag_chunks?on_conflict=id`, {
      headers: headers({ prefer: "resolution=merge-duplicates,return=minimal" }),
      body: points.slice(i, i + 50).map((p) => ({
        id: p.id,
        workspace,
        doc_id: docId,
        position: p.payload.position,
        title: p.payload.title,
        source: p.payload.source,
        section: p.payload.section,
        text: p.payload.text,
        char_start: p.payload.charStart,
        char_end: p.payload.charEnd,
        embedding: vec(p.vector),
      })),
    });
  }
}

export async function searchMMR(workspace, vector) {
  const rows = await request("Supabase", `${base()}/rpc/match_chunks`, {
    headers: headers(),
    body: { query_embedding: vec(vector), match_workspace: workspace, match_count: config.mmrCandidates },
  });
  if (!Array.isArray(rows)) throw new AppError("Supabase search failed. Did you run supabase/setup.sql?", 500);
  const items = rows.map((r) => ({ ...r, values: JSON.parse(r.embedding) }));
  return mmr(vector, items, { limit: config.topK, diversity: config.mmrDiversity }).map((r) => ({
    id: r.id,
    payload: {
      text: r.text, title: r.title, source: r.source, section: r.section,
      position: r.position, charStart: r.char_start, charEnd: r.char_end,
      docId: r.doc_id, workspace,
    },
  }));
}

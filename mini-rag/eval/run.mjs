// Usage: npm run eval -- https://your-app.vercel.app
import { readFile } from "node:fs/promises";

const base = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");
const read = (name) => readFile(new URL(name, import.meta.url), "utf8");
const gold = JSON.parse(await read("gold.json"));
const workspace = "eval-gold-set";

async function post(path, body) {
  const res = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path}: ${data.error}`);
  return data;
}

await post("/api/ingest", { workspace, title: "Library Handbook", source: "sample.md", text: await read("sample.md") });
await new Promise((done) => setTimeout(done, 4000)); // small pause after saving

let passed = 0, hits = 0, relevant = 0, returned = 0;
const answerable = gold.filter((g) => g.evidence).length;
for (const g of gold) {
  const r = await post("/api/query", { workspace, query: g.question });
  const ok = g.evidence
    ? !r.noAnswer && r.cited.length > 0 && g.expect.every((e) => new RegExp(`\\b${e}`, "i").test(r.answer.replace(/\[\d+\]/g, "")))
    : r.noAnswer;
  if (g.evidence) {
    const good = r.sources.filter((s) => s.text.includes(g.evidence)).length;
    hits += good > 0 ? 1 : 0;
    relevant += good;
    returned += r.sources.length;
  }
  passed += ok ? 1 : 0;
  console.log(`${ok ? "PASS" : "FAIL"}  ${g.question}\n      ${r.answer}`);
  await new Promise((done) => setTimeout(done, 7000)); // stay under the Cohere trial limit
}
console.log(`\nSuccess rate: ${passed}/${gold.length}`);
console.log(`Recall@4: ${hits}/${answerable}`);
console.log(`Precision of returned chunks: ${returned ? (relevant / returned).toFixed(2) : "n/a"}`);

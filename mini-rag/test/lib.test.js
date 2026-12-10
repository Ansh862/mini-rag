import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkText } from "../lib/chunk.js";
import { parseCitations } from "../lib/citations.js";

test("short text is one chunk", () => {
  assert.equal(chunkText("Hello world.").length, 1);
});

test("long text is split with overlap and no gaps", () => {
  const text = "# Intro\n\n" + "This is a sentence about retrieval. ".repeat(400);
  const chunks = chunkText(text);
  assert.ok(chunks.length > 1);
  for (let i = 1; i < chunks.length; i++) {
    const overlap = chunks[i - 1].charEnd - chunks[i].charStart;
    assert.ok(overlap > 300 && overlap <= 400, `overlap ${overlap}`);
  }
  assert.ok(chunks.every((c) => c.text.length <= 3200 && c.section === "Intro"));
  assert.equal(chunks.at(-1).charEnd, text.trim().length);
});

test("citations are normalised and invalid ones removed", () => {
  assert.deepEqual(parseCitations("A [1, 2]. B 【3†L1】 C [9].", 3), { answer: "A [1][2]. B [3] C .", cited: [1, 2, 3] });
});

import { mmr } from "../lib/mmr.js";

test("mmr prefers variety over near-duplicates", () => {
  const items = [
    { id: "a", values: [1, 0] },
    { id: "a2", values: [0.99, 0.141] },
    { id: "b", values: [0.8, 0.6] },
  ];
  const ids = mmr([1, 0], items, { limit: 2, diversity: 0.7 }).map((i) => i.id);
  assert.deepEqual(ids, ["a", "b"]);
});

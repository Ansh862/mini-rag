const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

// Maximal Marginal Relevance. Picks items that match the query but differ from
// ones already picked. diversity 0 = pure relevance, 1 = pure variety.
export function mmr(queryVec, items, { limit, diversity }) {
  const lambda = 1 - diversity;
  const rel = items.map((it) => dot(queryVec, it.values));
  const chosen = [];
  const left = new Set(items.keys());
  while (chosen.length < Math.min(limit, items.length)) {
    let best = -1, bestScore = -Infinity;
    for (const i of left) {
      const redundancy = chosen.length ? Math.max(...chosen.map((j) => dot(items[i].values, items[j].values))) : 0;
      const score = lambda * rel[i] - (1 - lambda) * redundancy;
      if (score > bestScore) [best, bestScore] = [i, score];
    }
    chosen.push(best);
    left.delete(best);
  }
  return chosen.map((i) => items[i]);
}

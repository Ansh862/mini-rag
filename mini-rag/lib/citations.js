export const NO_ANSWER = "I couldn't find an answer to that in the text you provided.";

// Normalises citation styles to [n], drops numbers that match no source,
// and returns which sources were actually cited.
export function parseCitations(raw, sourceCount) {
  const cited = new Set();
  const answer = raw
    .replace(/【\s*(\d+)[^】]*】/g, "[$1]")
    .replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, list) =>
      list
        .split(",")
        .map(Number)
        .filter((n) => n >= 1 && n <= sourceCount)
        .map((n) => (cited.add(n), `[${n}]`))
        .join(""),
    )
    .trim();
  return { answer, cited: [...cited].sort((a, b) => a - b) };
}

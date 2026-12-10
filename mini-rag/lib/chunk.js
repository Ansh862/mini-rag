// Rough token estimate (about 4 characters per token for English).
export const estimateTokens = (text) => Math.ceil(text.length / 4);

// Prefer to end a chunk at a paragraph, line, sentence or word boundary.
function findBreak(text, start, hardEnd) {
  const floor = start + Math.floor((hardEnd - start) * 0.6);
  for (const sep of ["\n\n", "\n", ". ", " "]) {
    const i = text.lastIndexOf(sep, hardEnd - sep.length);
    if (i >= floor) return i + sep.length;
  }
  return hardEnd;
}

// Section = the last markdown heading seen at or before the chunk's start.
function sectionAt(text, start) {
  const lineEnd = text.indexOf("\n", start);
  const head = text.slice(0, lineEnd === -1 ? text.length : lineEnd);
  const headings = [...head.matchAll(/^#{1,6}[ \t]+(.+)$/gm)];
  return headings.length ? headings.at(-1)[1].trim() : "Body";
}

export function chunkText(input, { chunkTokens = 800, overlapTokens = 100 } = {}) {
  const text = input.replace(/\r\n/g, "\n").trim();
  const size = chunkTokens * 4;
  const overlap = overlapTokens * 4;
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = start + size >= text.length ? text.length : findBreak(text, start, start + size);
    chunks.push({
      text: text.slice(start, end).trim(),
      position: chunks.length,
      section: sectionAt(text, start),
      charStart: start,
      charEnd: end,
    });
    if (end >= text.length) break;
    let next = Math.max(end - overlap, start + 1);
    const space = text.indexOf(" ", next);
    if (space !== -1 && space < end) next = space + 1;
    start = next;
  }
  return chunks.filter((c) => c.text);
}

const num = (v, d) => (v === undefined || v === "" || Number.isNaN(Number(v)) ? d : Number(v));

export const config = {
  collection: "rag_chunks",
  embedModel: "gemini-embedding-2",
  dimensions: 768,
  chunkTokens: 800,
  overlapTokens: 100,
  maxInputChars: 50000,
  topK: 10,
  mmrCandidates: 30,
  mmrDiversity: 0.3,
  rerankTopN: 4,
  rerankModel: process.env.COHERE_RERANK_MODEL || "rerank-v5.0-fast",
  minRerankScore: num(process.env.MIN_RERANK_SCORE, 0.1),
  llmProvider: process.env.LLM_PROVIDER === "groq" ? "groq" : "gemini",
  llmModel:
    process.env.LLM_PROVIDER === "groq"
      ? process.env.GROQ_MODEL || "openai/gpt-oss-120b"
      : process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
  llmFallbacks: ["gemini-2.5-flash-lite"],
  price: {
    embed: num(process.env.PRICE_EMBED_PER_M, 0.2),
    llmIn: num(process.env.PRICE_LLM_IN_PER_M, 0.15),
    llmOut: num(process.env.PRICE_LLM_OUT_PER_M, 0.6),
    rerank: num(process.env.PRICE_RERANK_PER_SEARCH, 0.002),
  },
};

export function env(name) {
  const value = process.env[name];
  if (!value) throw new AppError(`Server is missing the ${name} environment variable.`, 500);
  return value;
}

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

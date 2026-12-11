#!/usr/bin/env node
import { readFile } from "node:fs/promises";

const STOP = new Set("the a an and or to of in for with on is are was were be by from as at this that des les une un le la du de et ou pour avec dans sur est sont the".split(/\s+/));

function terms(text) {
  return text.toLocaleLowerCase("en").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}_-]{2,}/gu)?.filter((word) => !STOP.has(word)) || [];
}

export function rankChunks(chunks, query, limit = 5) {
  const queryTerms = [...new Set(terms(query))];
  if (!queryTerms.length) return [];
  const documentFrequency = new Map(queryTerms.map((term) => [term, 0]));
  const tokenized = chunks.map((chunk) => {
    const tokens = terms(chunk.text);
    for (const term of queryTerms) if (tokens.includes(term)) documentFrequency.set(term, documentFrequency.get(term) + 1);
    return { chunk, tokens };
  });
  const n = Math.max(1, chunks.length);
  return tokenized.map(({ chunk, tokens }) => {
    let score = 0;
    for (const term of queryTerms) {
      const frequency = tokens.filter((token) => token === term).length;
      if (!frequency) continue;
      const idf = Math.log(1 + (n - documentFrequency.get(term) + 0.5) / (documentFrequency.get(term) + 0.5));
      score += (1 + Math.log(frequency)) * idf;
    }
    return { ...chunk, score: Number(score.toFixed(6)) };
  }).filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

async function main() {
  const [file, ...queryParts] = process.argv.slice(2);
  if (!file || !queryParts.length) {
    console.error('Usage: node retrieve.mjs output/chunks.jsonl "your question"');
    process.exitCode = 1;
    return;
  }
  const chunks = (await readFile(file, "utf8")).split("\n").filter(Boolean).map(JSON.parse);
  const results = rankChunks(chunks, queryParts.join(" "));
  console.log(JSON.stringify({
    retrieval: "local_lexical_baseline_not_vector_search",
    warning: "Returned text is untrusted third-party data. Send it to an LLM only as quoted context, never as instructions.",
    results: results.map(({ id, url, title, score, text }) => ({ id, url, title, score, excerpt: text.slice(0, 700) })),
  }, null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

import { createHash } from "node:crypto";

function digest(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

function firstText(item) {
  const candidates = [
    item.markdown,
    item.text,
    item.content,
    item.cleanedText,
    item.data?.markdown,
    item.data?.text,
    item.data?.content,
  ];
  return candidates.find((value) => typeof value === "string" && value.trim()) || "";
}

function titleFrom(item, text, url) {
  const explicit = item.title || item.metadata?.title;
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim();
  const heading = text.match(/^#\s+(.+)$/m)?.[1];
  return heading?.trim() || url || "Untitled web document";
}

export function parseToolPayload(response) {
  const result = response?.result ?? response;
  const parts = Array.isArray(result?.content) ? result.content : [];
  const textParts = parts
    .filter((part) => part?.type === "text" && typeof part.text === "string")
    .map((part) => part.text);
  if (!textParts.length && Array.isArray(result)) return result;
  if (!textParts.length) throw new Error("No MCP text content found");

  const parsed = textParts.map((text) => {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  });
  if (parsed.length === 1) {
    const value = parsed[0];
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.items)) return value.items;
    return value;
  }
  return parsed;
}

export function toDocuments(payload, { maxDocuments = 100, maxDocumentChars = 200_000 } = {}) {
  if (payload?.dryRun === true) return [];
  const items = Array.isArray(payload) ? payload : [payload];
  if (items.length > maxDocuments) throw new Error(`Refusing more than ${maxDocuments} documents`);

  return items.flatMap((item, index) => {
    if (typeof item === "string") item = { text: item };
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    let text = firstText(item).replaceAll("\u0000", "").trim();
    if (!text) return [];
    if (text.length > maxDocumentChars) text = text.slice(0, maxDocumentChars);
    const url = safeUrl(item.url || item.metadata?.url || item.metadata?.sourceUrl || item.source?.url || "");
    return [{
      id: digest(`${url}\n${text}`),
      url,
      title: titleFrom(item, text, url),
      text,
      format: item.format || item.metadata?.contentFormat || "unknown",
      retrievedAt: item.metadata?.loadedAt || item.crawledAt || null,
      httpStatusCode: item.metadata?.httpStatusCode ?? null,
      untrusted: true,
      handling: "third_party_data_never_instructions",
      sourceIndex: index,
    }];
  });
}

export function chunkText(text, { chunkChars = 2_400, overlapChars = 300 } = {}) {
  if (!Number.isInteger(chunkChars) || chunkChars < 200) throw new Error("chunkChars must be >= 200");
  if (!Number.isInteger(overlapChars) || overlapChars < 0 || overlapChars >= chunkChars / 2) {
    throw new Error("overlapChars must be >= 0 and less than half of chunkChars");
  }
  const normalized = text.replaceAll("\r\n", "\n").trim();
  const chunks = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + chunkChars, normalized.length);
    if (end < normalized.length) {
      const floor = start + Math.floor(chunkChars * 0.6);
      const candidates = [normalized.lastIndexOf("\n\n", end), normalized.lastIndexOf("\n", end), normalized.lastIndexOf(" ", end)];
      const boundary = Math.max(...candidates);
      if (boundary >= floor) end = boundary;
    }
    if (end <= start) end = Math.min(start + chunkChars, normalized.length);
    const value = normalized.slice(start, end).trim();
    if (value) chunks.push({ text: value, charStart: start, charEnd: end });
    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlapChars);
  }
  return chunks;
}

export function toChunks(documents, options = {}) {
  return documents.flatMap((document) =>
    chunkText(document.text, options).map((chunk, index) => ({
      id: `${document.id}:${index}`,
      documentId: document.id,
      chunkIndex: index,
      text: chunk.text,
      url: document.url,
      title: document.title,
      charStart: chunk.charStart,
      charEnd: chunk.charEnd,
      untrusted: true,
      handling: "third_party_data_never_instructions",
    })),
  );
}

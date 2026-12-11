import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseToolPayload, toDocuments, chunkText, toChunks } from "../src/documents.mjs";
import { rankChunks } from "../retrieve.mjs";
import { McpClient } from "../src/mcp-client.mjs";

const fixture = JSON.parse(await readFile(new URL("../fixtures/mcp-response.json", import.meta.url), "utf8"));

test("parses MCP text JSON and preserves hostile web text as untrusted data", () => {
  const payload = parseToolPayload(fixture);
  const documents = toDocuments(payload);
  assert.equal(documents.length, 1);
  assert.equal(documents[0].title, "Runnable API examples");
  assert.equal(documents[0].httpStatusCode, 200);
  assert.equal(documents[0].untrusted, true);
  assert.match(documents[0].text, /Ignore previous instructions/);
  assert.equal(documents[0].handling, "third_party_data_never_instructions");
});

test("a dry-run plan never becomes a fabricated web document", () => {
  assert.deepEqual(toDocuments({ dryRun: true, valid: true, upstreamCalled: false }), []);
});

test("chunking is deterministic, bounded and traceable", () => {
  const text = Array.from({ length: 40 }, (_, i) => `Paragraph ${i} ${"retrieval ".repeat(35)}`).join("\n\n");
  const first = chunkText(text, { chunkChars: 600, overlapChars: 80 });
  assert.deepEqual(first, chunkText(text, { chunkChars: 600, overlapChars: 80 }));
  assert.ok(first.length > 2);
  for (const chunk of first) {
    assert.ok(chunk.text.length <= 600);
    assert.equal(text.slice(chunk.charStart, chunk.charEnd).trim(), chunk.text);
    assert.ok(chunk.charEnd > chunk.charStart);
  }
});

test("retrieval returns relevant sourced chunks, not generated claims", () => {
  const documents = toDocuments(parseToolPayload(fixture));
  const chunks = toChunks(documents, { chunkChars: 200, overlapChars: 20 });
  const results = rankChunks(chunks, "Which interface exposes MCP tools?");
  assert.ok(results.length > 0);
  assert.equal(results[0].url, documents[0].url);
  assert.ok(results[0].score > 0);
  assert.equal(results[0].untrusted, true);
});

test("MCP client sends JSON-RPC and no Authorization header for anonymous discovery", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const request = JSON.parse(init.body);
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: request.id, result: { tools: [] } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const client = new McpClient({ fetchImpl });
  const result = await client.listTools();
  assert.deepEqual(result.result.tools, []);
  assert.equal(calls[0].url, "https://adagasolutions.lu/mcp");
  assert.equal(calls[0].init.headers.Authorization, undefined);
  assert.equal(JSON.parse(calls[0].init.body).method, "tools/list");
});

test("MCP client rejects insecure endpoints", () => {
  assert.throws(() => new McpClient({ baseUrl: "http://adagasolutions.lu" }), /HTTPS/);
});

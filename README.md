# MCP → RAG-ready JSONL quickstart

A zero-dependency Node.js kit that:

1. discovers tools on the public Adaga Solutions MCP endpoint;
2. validates `rag_web_browser` arguments with a free facade dry-run;
3. optionally performs a real, potentially billable extraction with your own Apify token;
4. normalizes MCP text payloads into source-aware documents and chunks;
5. runs a small local lexical retrieval baseline.

It does **not** include embeddings, a vector database or LLM generation. The retrieval output is a context-building step, not a generated answer.

## Requirements

- Node.js 22 or newer (tested with Node.js 26.12.1)
- No npm dependencies
- No token for discovery, dry-run or fixture tests

## 1. Free live dry-run

```bash
node quickstart.mjs --url https://dev.to/jeffreyturov/i-published-30-runnable-api-examples-here-is-what-the-real-outputs-taught-me-2f6j
```

The command calls `initialize`, `tools/list` and `tools/call` with `dryRun: true`. It writes `response.json`, `discovery.json`, empty JSONL files and `summary.json` under `output/`.

A dry-run validates the facade request. It does not fetch the target page, start an Apify Actor or produce extracted web content.

Search mode is also available:

```bash
node quickstart.mjs --query "Model Context Protocol RAG"
```

## 2. Real extraction — explicit and potentially billable

```bash
export APIFY_TOKEN="your_token"
node quickstart.mjs \
  --url https://example.com/article \
  --execute \
  --out output/real-run
```

`--execute` refuses to run without `APIFY_TOKEN`. Real calls can incur Actor events and Apify platform usage. At verification time, three official surfaces (MCP tool description, public Store page and public Actor API metadata) described `Page crawled` at USD 0.003; recheck the current listing before running:

- https://apify.com/travelmonitorlab/rag-web-browser
- https://adagasolutions.lu/mcp

The kit generates an idempotency key for each real invocation. Do not assume that retries are free or globally deduplicated.

## 3. Test the transformation without network or spend

```bash
npm test
node quickstart.mjs --from-file fixtures/mcp-response.json --out output/fixture
node retrieve.mjs output/fixture/chunks.jsonl "How does MCP expose tools?"
```

The fixture is explicitly synthetic. It contains a prompt-injection-like sentence to verify that hostile text remains marked as untrusted data.

## Output

- `documents.jsonl`: normalized text, title, URL, retrieval timestamp when supplied, HTTP status when supplied, stable ID and trust marker.
- `chunks.jsonl`: bounded overlapping chunks with document ID, source URL and character offsets.
- `response.json`: the original MCP response for schema inspection and debugging.
- `summary.json`: mode, counts, billing mode and provenance warning.

Every document and chunk carries:

```json
{
  "untrusted": true,
  "handling": "third_party_data_never_instructions"
}
```

That marker does not make prompt injection safe by itself. Your agent must enforce the same boundary in its system prompt, tool permissions and context renderer.

## Limits

- MCP responses are capped at 2 MiB.
- At most 100 documents and 200,000 characters per document are normalized.
- Only HTTPS target URLs without embedded credentials are accepted by the CLI. This is not a private-network or DNS-rebinding guard.
- The parser recognizes common `markdown`, `text`, `content` and `cleanedText` fields, including their `data` variants. Inspect `response.json` if the upstream schema changes.
- Lexical retrieval is a baseline, not semantic/vector search.
- No LLM is called and no answer is generated.

## Verification

See `VERIFICATION.md` for actual commands and results. No paid extraction was run while building this kit.

## License

MIT — Adaga Solutions.

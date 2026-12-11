# Verification record

Verified on 2026-12-11 at 00:06 UTC with Node.js v26.12.1.

## Static and unit checks

Command:

```bash
node --check src/mcp-client.mjs
node --check src/documents.mjs
node --check quickstart.mjs
node --check retrieve.mjs
npm test
```

Observed result: all four syntax checks passed; 6 tests passed, 0 failed.

Covered behavior:

- MCP text JSON parsing;
- hostile fixture text retained as untrusted data;
- dry-run plans never converted into fake documents;
- deterministic bounded chunks with valid source offsets;
- sourced lexical retrieval;
- anonymous MCP discovery without an Authorization header;
- rejection of insecure HTTP MCP endpoints.

## Real MCP dry-run

Command:

```bash
node quickstart.mjs --out evidence/live-dry-run
```

Observed result:

```json
{
  "mode": "dry-run",
  "tool": "rag_web_browser",
  "upstreamActorCalled": false,
  "documentCount": 0,
  "chunkCount": 0,
  "dryRunPlan": {
    "dryRun": true,
    "valid": true,
    "errors": [],
    "actor": "rag-web-browser",
    "upstreamCalled": false,
    "authenticationRequired": false
  }
}
```

The live discovery recorded protocol `2025-06-18`, server `adaga-solutions-toolbox` version `1.5.0`, and 16 tools at that point in time. Raw proof: `evidence/live-dry-run/discovery.json` and `response.json`.

## Fixture transformation and retrieval

Command:

```bash
node quickstart.mjs --from-file fixtures/mcp-response.json --out evidence/fixture-run
node retrieve.mjs evidence/fixture-run/chunks.jsonl "How does MCP expose tools?"
```

Observed result: one document, one chunk, one sourced retrieval result with score 0.575364. The source fixture is synthetic and says so explicitly; it is not claimed as a real extraction.

## Real-execution guard

Command:

```bash
env -u APIFY_TOKEN node quickstart.mjs --execute --out evidence/blocked-execute
```

Observed result: exit code 1 with `APIFY_TOKEN is required for --execute`. The token check occurs before the MCP client is constructed or any network request is made.

## Pricing cross-check

At verification time, `Page crawled` = USD 0.003 appeared on all three official surfaces checked:

1. live MCP `tools/list` description;
2. https://apify.com/travelmonitorlab/rag-web-browser;
3. https://api.apify.com/v2/acts/gzVPU0K5Ob0qObrto (`pricingInfos`).

This is not a total-cost guarantee: platform usage can be additional, and pricing can change.

## Deliberately not done

- No real Actor run was started.
- No paid content extraction was performed.
- No anonymous last-run dataset was accessible: Apify returned HTTP 401 `token-not-provided`.
- No vector search, embeddings or LLM generation is claimed.

## Publication verification

- GitHub: https://github.com/jeffreyturov-dev/adaga-mcp-rag-kit — visibility `PUBLIC`, default branch `main`; remote README SHA-256 matched the local file.
- DEV article: ID 5235084, published at 2026-12-11T00:43:13Z under organization Adaga Solutions (`adagasolutions`, ID 16986).
- Public API read-back: all 9,337 Markdown characters exactly matched the approved local source; GitHub and MCP links were present.
- Anonymous browser read-back: article title, `Jeffrey Turov for Adaga Solutions`, and CTA `Open the toolbox` → https://adagasolutions.lu/toolbox/ were visible.
- Organization page: https://dev.to/adagasolutions displayed one published post and header CTA `Explore the AI toolbox` → https://adagasolutions.lu/toolbox/.
- Structured proof: `evidence/publication.json`.

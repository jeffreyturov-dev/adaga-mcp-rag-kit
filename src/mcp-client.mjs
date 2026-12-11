const DEFAULT_BASE_URL = "https://adagasolutions.lu";

export class McpError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = "McpError";
    Object.assign(this, details);
  }
}

async function readLimited(response, maxBytes) {
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > maxBytes) {
    throw new McpError(`MCP response exceeds ${maxBytes} bytes`, { status: response.status });
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) {
      throw new McpError(`MCP response exceeds ${maxBytes} bytes`, { status: response.status });
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export class McpClient {
  constructor({
    baseUrl = DEFAULT_BASE_URL,
    token = "",
    fetchImpl = fetch,
    timeoutMs = 30_000,
    maxResponseBytes = 2 * 1024 * 1024,
    idempotencyKey = "",
  } = {}) {
    const url = new URL(baseUrl);
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new McpError("The MCP endpoint must be an HTTPS URL without embedded credentials");
    }
    this.endpoint = new URL("/mcp", url).toString();
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.maxResponseBytes = maxResponseBytes;
    this.idempotencyKey = idempotencyKey;
    this.nextId = 1;
  }

  async request(method, params = {}, { realCall = false } = {}) {
    const id = this.nextId++;
    const headers = {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (realCall && this.idempotencyKey) headers["Idempotency-Key"] = this.idempotencyKey;

    let response;
    try {
      response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new McpError(`MCP transport failed: ${error.message}`, { cause: error });
    }

    const text = await readLimited(response, this.maxResponseBytes);
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new McpError(`MCP returned non-JSON content (HTTP ${response.status})`, {
        status: response.status,
        preview: text.slice(0, 300),
      });
    }
    if (!response.ok) {
      throw new McpError(`MCP HTTP ${response.status}`, { status: response.status, payload });
    }
    if (payload.jsonrpc !== "2.0" || payload.id !== id) {
      throw new McpError("Invalid JSON-RPC response envelope", { payload });
    }
    if (payload.error) {
      throw new McpError(`MCP error ${payload.error.code}: ${payload.error.message}`, {
        rpcError: payload.error,
      });
    }
    return payload;
  }

  initialize() {
    return this.request("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "adaga-mcp-rag-kit", version: "1.0.0" },
    });
  }

  listTools() {
    return this.request("tools/list", {});
  }

  callTool(name, args, { realCall = false } = {}) {
    if (!/^[a-z][a-z0-9_]{2,80}$/.test(name)) throw new McpError("Invalid MCP tool name");
    return this.request("tools/call", { name, arguments: args }, { realCall });
  }
}

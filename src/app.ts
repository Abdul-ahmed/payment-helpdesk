import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { clientIp } from './clientIp.ts';
import { createMcpServer } from './mcp.ts';
import { isAllowedRequest } from './originCheck.ts';
import { RateLimiter } from './rateLimit.ts';
import { UsageMeter } from './usage.ts';

const MAX_BODY_BYTES = 16 * 1024;

export interface AppOptions {
  siteKey: string;
  allowedHosts: string[];
  requestsPerMinute: number;
}

export function createApp({ siteKey, allowedHosts, requestsPerMinute }: AppOptions): Server {
  const usage = new UsageMeter();
  const limiter = new RateLimiter(requestsPerMinute, 60_000);

  async function handleMcp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!isAllowedRequest(req.headers.host, req.headers.origin, allowedHosts)) {
      return sendError(res, 403, 'Host or Origin not allowed');
    }
    const waitSeconds = limiter.check(clientIp(req.socket.remoteAddress, req.headers['x-forwarded-for']?.toString()));
    if (waitSeconds > 0) {
      res.setHeader('retry-after', waitSeconds);
      return sendError(res, 429, 'Too many requests');
    }
    // GET opens an event stream and DELETE ends a session. This server keeps no sessions, so it needs neither.
    if (req.method !== 'POST') {
      res.setHeader('allow', 'POST');
      return sendError(res, 405, 'Method not allowed');
    }

    // Stateless: a fresh server and transport for each request.
    const server = createMcpServer(usage);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      maxRequestBodySize: MAX_BODY_BYTES, // the transport answers 413 above this
    });
    res.on('close', () => { void transport.close(); void server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const path = (req.url ?? '/').split('?')[0];

    if (path === '/api/mcp') return handleMcp(req, res);

    if (path === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }

    if (path === '/api/usage') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(usage.totals()));
      return;
    }

    if (path === '/') {
      const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(page.replace('__SITE_KEY__', siteKey.replace(/[^\w-]/g, '')));
      return;
    }

    res.writeHead(404).end('Not found');
  }

  return createServer((req, res) => {
    // Without this catch, one failed request would stop the whole process.
    handle(req, res).catch((error: unknown) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else sendError(res, 500, 'Internal server error');
    });
  });
}

// MCP clients expect errors in JSON-RPC form.
function sendError(res: ServerResponse, status: number, message: string): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

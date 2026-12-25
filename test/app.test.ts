import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApp } from '../src/app.ts';

async function start(t: TestContext, requestsPerMinute = 100): Promise<string> {
  const app = createApp({ siteKey: 'tpk_test', allowedHosts: ['127.0.0.1'], requestsPerMinute });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.close(); app.closeAllConnections(); });
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

function post(url: string, body: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${url}/api/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body,
  });
}

const listTools = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });

test('an MCP client can call every tool, and each call is counted', async (t) => {
  const url = await start(t);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/api/mcp`)));
  t.after(() => client.close());

  const payment = await client.callTool({ name: 'get_transaction', arguments: { reference: 'TXN-1002' } });
  assert.match(JSON.stringify(payment.content), /pending/);
  const recent = await client.callTool({ name: 'list_recent_transactions', arguments: {} });
  assert.match(JSON.stringify(recent.content), /TXN-1004/);
  const advice = await client.callTool({ name: 'explain_failure', arguments: { reference: 'TXN-1003' } });
  assert.match(JSON.stringify(advice.content), /Add money/);
  await client.callTool({ name: 'explain_failure', arguments: { reference: 'TXN-9999' } });

  const usage = await (await fetch(`${url}/api/usage`)).json();
  assert.deepEqual(usage, { get_transaction: 1, list_recent_transactions: 1, explain_failure: 2 });
});

test('a payment lookup includes the next step, and descriptions name no tools', async (t) => {
  const url = await start(t);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/api/mcp`)));
  t.after(() => client.close());

  const lookUp = async (reference: string) =>
    JSON.stringify((await client.callTool({ name: 'get_transaction', arguments: { reference } })).content);
  assert.match(await lookUp('TXN-1004'), /nextStep.*has not expired/);
  assert.match(await lookUp('TXN-1002'), /nextStep.*Do not pay again/);
  assert.doesNotMatch(await lookUp('TXN-1001'), /nextStep/);

  const { tools } = await client.listTools();
  assert.equal(tools.length, 3);
  for (const { description } of tools) {
    assert.match(description ?? '', /never mention tools/);
    for (const { name } of tools) assert.ok(!description?.includes(name));
  }
});

test('answers 429 with a wait time once an address is over the limit', async (t) => {
  const url = await start(t, 1);
  assert.equal((await post(url, listTools)).status, 200);
  const blocked = await post(url, listTools);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
});

test('visitors behind the proxy each get their own limit', async (t) => {
  const url = await start(t, 1);
  assert.equal((await post(url, listTools, { 'x-forwarded-for': '203.0.113.1' })).status, 200);
  assert.equal((await post(url, listTools, { 'x-forwarded-for': '203.0.113.1' })).status, 429);
  assert.equal((await post(url, listTools, { 'x-forwarded-for': '203.0.113.2' })).status, 200);
});

test('refuses bad requests with a clear status', async (t) => {
  const url = await start(t);
  assert.equal((await post(url, 'not json')).status, 400);
  assert.equal((await post(url, JSON.stringify({ pad: 'x'.repeat(20_000) }))).status, 413);
  assert.equal((await post(url, listTools, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await fetch(`${url}/api/mcp`)).status, 405);
});

test('refuses an unknown Host header', async (t) => {
  const url = await start(t);
  const req = request(`${url}/api/mcp`, { method: 'POST', headers: { host: 'evil.example' } }).end();
  const [res] = await once(req, 'response');
  res.resume();
  assert.equal(res.statusCode, 403);
});

test('a malformed path does not stop the server', async (t) => {
  const url = await start(t);
  assert.equal((await fetch(`${url}//`)).status, 404);
  assert.match(await (await fetch(url)).text(), /data-site-key="tpk_test"/);
});

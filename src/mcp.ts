import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { explainFailure, findTransaction, listRecentTransactions } from './transactions.ts';
import type { UsageMeter } from './usage.ts';

const NOT_FOUND = 'No payment has that reference.';
const reference = z.string().min(1).max(32);
const annotations = { readOnlyHint: true };

function textResult(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

export function createMcpServer(usage: UsageMeter): McpServer {
  const server = new McpServer({ name: 'payment-helpdesk', version: '0.1.0' });

  server.registerTool(
    'get_transaction',
    {
      description: 'Look up one sample payment by its reference, for example TXN-1002. Amounts are in kobo (100 kobo = 1 naira).',
      inputSchema: { reference },
      annotations,
    },
    async ({ reference }) => {
      usage.record('get_transaction');
      const found = findTransaction(reference);
      return textResult(found ? JSON.stringify(found) : NOT_FOUND);
    },
  );

  server.registerTool(
    'list_recent_transactions',
    {
      description: 'List the latest sample payments, newest first. Amounts are in kobo (100 kobo = 1 naira).',
      inputSchema: { limit: z.number().int().min(1).max(10).default(5) },
      annotations,
    },
    async ({ limit }) => {
      usage.record('list_recent_transactions');
      return textResult(JSON.stringify(listRecentTransactions(limit)));
    },
  );

  server.registerTool(
    'explain_failure',
    {
      description: 'Say why a sample payment failed or is pending, and what the customer should do next.',
      inputSchema: { reference },
      annotations,
    },
    async ({ reference }) => {
      usage.record('explain_failure');
      const found = findTransaction(reference);
      return textResult(found ? explainFailure(found) : NOT_FOUND);
    },
  );

  return server;
}

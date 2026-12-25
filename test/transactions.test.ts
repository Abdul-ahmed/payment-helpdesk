import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explainFailure, findTransaction, listRecentTransactions } from '../src/transactions.ts';

function explain(reference: string): string {
  const found = findTransaction(reference);
  assert.ok(found);
  return explainFailure(found);
}

test('finds a payment whatever the case of the reference', () => {
  assert.equal(findTransaction(' txn-1002 ')?.status, 'pending');
});

test('returns nothing for an unknown reference', () => {
  assert.equal(findTransaction('TXN-9999'), undefined);
});

test('lists the newest payments first, up to the limit', () => {
  assert.deepEqual(listRecentTransactions(2).map((t) => t.reference), ['TXN-1004', 'TXN-1003']);
});

test('gives a next step that fits the reason a payment failed', () => {
  assert.match(explain('TXN-1003'), /Add money/);
  assert.match(explain('TXN-1004'), /has not expired/);
});

test('warns against paying again while a payment is pending', () => {
  assert.match(explain('TXN-1002'), /Do not pay again/);
});

test('says there is nothing to fix for a successful payment', () => {
  assert.match(explain('TXN-1001'), /nothing to fix/);
});

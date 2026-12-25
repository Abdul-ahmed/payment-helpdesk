export type Status = 'successful' | 'pending' | 'failed';

export interface Transaction {
  reference: string;
  amountKobo: number;
  channel: 'card' | 'bank_transfer' | 'ussd';
  status: Status;
  reason?: string;
  createdAt: string;
}

// Sample data only: no real customers or payments.
const transactions: Transaction[] = [
  { reference: 'TXN-1001', amountKobo: 1_500_000, channel: 'card', status: 'successful', createdAt: '2026-12-20T09:12:00Z' },
  { reference: 'TXN-1002', amountKobo: 250_000, channel: 'bank_transfer', status: 'pending', reason: 'Waiting for bank confirmation', createdAt: '2026-12-22T14:03:00Z' },
  { reference: 'TXN-1003', amountKobo: 800_000, channel: 'ussd', status: 'failed', reason: 'Insufficient funds', createdAt: '2026-12-23T18:40:00Z' },
  { reference: 'TXN-1004', amountKobo: 420_000, channel: 'card', status: 'failed', reason: 'Expired card', createdAt: '2026-12-24T11:25:00Z' },
];

const failedSteps: Record<string, string> = {
  'Insufficient funds': 'Add money to the account, or use another one, then try the payment again.',
  'Expired card': 'Use a card that has not expired, or pay by bank transfer.',
};

export function findTransaction(reference: string): Transaction | undefined {
  return transactions.find((t) => t.reference === reference.trim().toUpperCase());
}

export function listRecentTransactions(limit: number): Transaction[] {
  // ISO dates in the same time zone sort correctly as plain text.
  return transactions.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}

/** What the customer should do next, or nothing when the payment was successful. */
export function nextStep({ status, reason }: Transaction): string | undefined {
  if (status === 'successful') return undefined;
  // Paying again while the first payment is pending could charge the customer twice.
  if (status === 'pending') return 'Do not pay again yet. Wait for it to be confirmed or to fail.';
  return failedSteps[reason ?? ''] ?? 'Contact support with the payment reference before trying again.';
}

export function explainFailure(transaction: Transaction): string {
  const { reference, status, reason } = transaction;
  const next = nextStep(transaction);
  if (!next) return `${reference} was successful. There is nothing to fix.`;
  return `${reference} ${status === 'pending' ? 'is pending' : 'failed'}: ${reason ?? 'no reason given'}. ${next}`;
}

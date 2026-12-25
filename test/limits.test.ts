import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientIp } from '../src/clientIp.ts';
import { isAllowedRequest } from '../src/originCheck.ts';
import { RateLimiter } from '../src/rateLimit.ts';
import { UsageMeter } from '../src/usage.ts';

test('the limiter blocks a key over its limit, leaves others alone, and resets', () => {
  const limiter = new RateLimiter(2, 60_000);
  assert.equal(limiter.check('a', 0), 0);
  assert.equal(limiter.check('a', 0), 0);
  assert.equal(limiter.check('a', 15_000), 45);
  assert.equal(limiter.check('b', 15_000), 0);
  assert.equal(limiter.check('a', 60_000), 0);
});

test('a forwarded address is believed only from this machine', () => {
  assert.equal(clientIp('127.0.0.1', '203.0.113.7'), '203.0.113.7');
  assert.equal(clientIp('127.0.0.1', '1.1.1.1, 203.0.113.7'), '203.0.113.7');
  assert.equal(clientIp('127.0.0.1', undefined), '127.0.0.1');
  assert.equal(clientIp('198.51.100.9', '203.0.113.7'), '198.51.100.9');
});

test('the meter counts calls for each tool', () => {
  const usage = new UsageMeter();
  usage.record('x');
  usage.record('x');
  usage.record('y');
  assert.deepEqual(usage.totals(), { x: 2, y: 1 });
});

test('only our own hosts and our own pages are allowed', () => {
  const hosts = ['localhost'];
  assert.equal(isAllowedRequest('localhost:3000', 'http://localhost:3000', hosts), true);
  assert.equal(isAllowedRequest('localhost:3000', undefined, hosts), true);
  assert.equal(isAllowedRequest('localhost:3000', 'http://localhost:4000', hosts), false);
  assert.equal(isAllowedRequest('localhost:3000', 'https://evil.example', hosts), false);
  assert.equal(isAllowedRequest('localhost:3000', 'null', hosts), false);
  assert.equal(isAllowedRequest('evil.example', 'http://evil.example', hosts), false);
  assert.equal(isAllowedRequest(undefined, undefined, hosts), false);
});

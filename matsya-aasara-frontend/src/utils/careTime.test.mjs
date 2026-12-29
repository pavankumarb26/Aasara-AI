import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCareTime } from './careTime.js';

test('UTC scheduled timestamp displays at its Asia/Kolkata wall time', () => {
  const display = formatCareTime('2026-12-29T17:19:00Z');
  assert.match(display, /29 Dec 2026/);
  assert.match(display, /10:49 pm IST/i);
});

test('timestamp already containing an India offset keeps the same local time', () => {
  const display = formatCareTime('2026-12-29T22:49:00+05:30');
  assert.match(display, /29 Dec 2026/);
  assert.match(display, /10:49 pm IST/i);
});

test('missing and invalid timestamps are explicit', () => {
  assert.equal(formatCareTime(null), 'Not recorded');
  assert.equal(formatCareTime('not-a-date'), 'Invalid timestamp');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler, { validateEvent } from '../netlify/functions/calendar.js';

const oneOff = { club: 'club', title: 'Dance', type: 'Event', recurring: false, date: '2027-02-26', dances: ['Salsa'] };

test('validates one-off and recurring events', () => {
  assert.equal(validateEvent(oneOff).date, '2027-02-26');
  const weekly = validateEvent({ ...oneOff, recurring: true, weekday: 5, every: 2, from: '2027-02-26' });
  assert.equal(weekly.weekday, 5);
  assert.equal(weekly.every, 2);
  assert.equal(weekly.date, undefined);
});

test('rejects invalid dates, recurrence, URLs and oversized fields', () => {
  assert.throws(() => validateEvent({ ...oneOff, date: '2027-02-30' }), /date/);
  assert.throws(() => validateEvent({ ...oneOff, endDate: '2027-02-25' }), /End date/);
  assert.throws(() => validateEvent({ ...oneOff, recurring: true, weekday: 4, every: 2, from: '2027-02-26' }), /weekday/);
  assert.throws(() => validateEvent({ ...oneOff, url: 'javascript:alert(1)' }), /url/);
  assert.throws(() => validateEvent({ ...oneOff, title: 'x'.repeat(161) }), /title/);
});

test('rejects unauthenticated moderation and malformed submissions', async () => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
  process.env.NEON_AUTH_BASE_URL = 'https://auth.example.com/auth';
  process.env.NEON_AUTH_JWKS_URL = 'https://auth.example.com/jwks';
  process.env.CALENDAR_ADMIN_USER_ID = 'admin';
  const review = await handler(new Request('https://example.com/api/review'));
  assert.equal(review.status, 401);
  const submission = await handler(new Request('https://example.com/api/submissions', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...oneOff, date: '2027-02-30' })
  }));
  assert.equal(submission.status, 400);
});

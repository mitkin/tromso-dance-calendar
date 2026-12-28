import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import handler, { validateEvent } from '../netlify/functions/calendar.js';
import { authenticatedRequest, AuthenticationError } from '../src/auth.js';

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

test('authenticated requests attach a token and surface expired sessions', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ message: 'ok' }));
  const auth = { token: async () => ({ data: { token: 'test-token' } }) };
  await authenticatedRequest(auth, '/api/submissions', { method: 'POST' });
  assert.equal(fetch.mock.calls[0].arguments[1].headers.Authorization, 'Bearer test-token');

  await assert.rejects(authenticatedRequest({ token: async () => ({ data: null }) }, '/api/submissions'), AuthenticationError);
  fetch.mock.mockImplementation(async () => Response.json({ error: 'Session expired' }, { status: 401 }));
  await assert.rejects(authenticatedRequest(auth, '/api/submissions'), AuthenticationError);
});

test('requires a valid authenticated token for submissions and an administrator for review', async t => {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA');
  const publicJwk = { ...await exportJWK(publicKey), kid: 'test-key', alg: 'EdDSA', use: 'sig' };
  const server = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ keys: [publicJwk] }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
  process.env.NEON_AUTH_BASE_URL = origin + '/auth';
  process.env.NEON_AUTH_JWKS_URL = origin + '/jwks';
  process.env.CALENDAR_ADMIN_USER_ID = 'admin';
  const token = (sub, role = 'authenticated', issuer = origin, expiration = '5m') => new SignJWT({ role })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key' })
    .setSubject(sub).setIssuer(issuer).setIssuedAt().setExpirationTime(expiration).sign(privateKey);
  const submission = async bearer => handler(new Request('https://example.com/api/submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(bearer ? { authorization: 'Bearer ' + bearer } : {}) },
    body: JSON.stringify({ ...oneOff, date: '2027-02-30' })
  }));
  const review = async bearer => handler(new Request('https://example.com/api/review', {
    headers: bearer ? { authorization: 'Bearer ' + bearer } : {}
  }));
  const permissions = async bearer => handler(new Request('https://example.com/api/permissions', {
    headers: bearer ? { authorization: 'Bearer ' + bearer } : {}
  }));
  assert.equal((await permissions()).status, 401);
  assert.equal((await permissions('invalid')).status, 401);
  assert.equal((await permissions(await token('admin', 'anonymous'))).status, 401);
  assert.equal((await permissions(await token('admin', 'authenticated', origin, '-1m'))).status, 401);
  const databaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  assert.deepEqual(await (await permissions(await token('visitor'))).json(), { isAdmin: false });
  assert.deepEqual(await (await permissions(await token('admin'))).json(), { isAdmin: true });
  process.env.DATABASE_URL = databaseUrl;
  assert.equal((await submission()).status, 401);
  assert.equal((await submission('invalid')).status, 401);
  assert.equal((await submission(await token('visitor', 'anonymous'))).status, 401);
  assert.equal((await submission(await token('visitor', 'authenticated', 'https://wrong.example'))).status, 401);
  assert.equal((await submission(await token('visitor', 'authenticated', origin, '-1m'))).status, 401);
  assert.equal((await submission(await token('visitor'))).status, 400);
  assert.equal((await review()).status, 401);
  assert.equal((await review(await token('visitor'))).status, 401);
  const adminReview = await handler(new Request('https://example.com/api/review', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + await token('admin'), 'content-type': 'application/json' },
    body: JSON.stringify({ id: '1', status: 'invalid' })
  }));
  assert.equal(adminReview.status, 400);
});

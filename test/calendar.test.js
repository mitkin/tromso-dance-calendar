import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { neonConfig } from '@neondatabase/serverless';
import handler, { validateEvent } from '../netlify/functions/calendar.js';
import { authenticatedRequest, AuthenticationError } from '../src/auth.js';
import { reviewDetails } from '../src/review-details.js';
import { danceStylesFromEvents, organizersFromEvents } from '../src/event-options.js';

const oneOff = { club: 'club', title: 'Dance', type: 'Event', recurring: false, date: '2027-02-26', dances: ['Salsa'] };

test('derives distinct dance styles from event data', () => {
  assert.deepEqual(danceStylesFromEvents([
    { dances: ['Zouk', 'Salsa'] }, { dances: ['Salsa', 'Tango'] }, {}, { dances: [] }
  ]), ['Salsa', 'Tango', 'Zouk']);
  assert.deepEqual(danceStylesFromEvents([]), []);
});

test('derives organizers from events and resolves known club names', () => {
  const clubs = [{ id: 'existing', name: 'Existing club' }, { id: 'unused', name: 'Unused club' }];
  const events = [{ club: 'existing' }, { club: 'New organizer' }, { club: 'existing' }, {}];
  assert.deepEqual(organizersFromEvents(events, clubs), [
    { id: 'existing', name: 'Existing club' },
    { id: 'New organizer', name: 'New organizer' }
  ]);
  assert.deepEqual(organizersFromEvents([], clubs), []);
});

test('rejects malformed attendance before touching the database', async () => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';
  const vote = { eventId: 'neon|1|2027-02-26', client: '3f2b8a1e-9c4d-4e6f-8a2b-1c3d5e7f9a0b', going: true };
  for (const body of [{ ...vote, eventId: 'club|Dance|2027-02-26' }, { ...vote, client: 'x' }, { ...vote, going: 'yes' }, null]) {
    const response = await handler(new Request('https://example.com/api/going', { method: 'POST', body: JSON.stringify(body) }));
    assert.equal(response.status, 400);
  }
});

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

test('review details describe one-off and recurring submissions', () => {
  const clubs = [{ id: 'club', name: 'Dance club' }];
  const oneOffDetails = Object.fromEntries(reviewDetails({ ...validateEvent(oneOff), venue: 'Main hall', desc: 'All welcome' }, clubs));
  assert.equal(oneOffDetails.Organizer, 'Dance club');
  assert.equal(oneOffDetails.Schedule, '2027-02-26');
  assert.equal(oneOffDetails.Venue, 'Main hall');
  assert.equal(oneOffDetails['Dance styles'], 'Salsa');
  assert.equal(oneOffDetails.Description, 'All welcome');
  const recurring = validateEvent({ ...oneOff, recurring: true, weekday: 5, every: 2, from: '2027-02-26', until: '2027-05-01' });
  const recurringDetails = Object.fromEntries(reviewDetails(recurring, clubs));
  assert.equal(recurringDetails.Schedule, 'Every two weeks on Friday');
  assert.equal(recurringDetails['First date'], '2027-02-26');
  assert.equal(recurringDetails['Until date'], '2027-05-01');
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

test('authorizes submissions, review and published-event management', async t => {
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

  const records = new Map([
    ['1', { status: 'approved', event: validateEvent(oneOff) }],
    ['2', { status: 'approved', event: validateEvent({ ...oneOff, recurring: true, weekday: 5, every: 2, from: '2027-02-26' }) }],
    ['3', { status: 'pending', event: validateEvent(oneOff) }],
    ['4', { status: 'rejected', event: validateEvent(oneOff) }]
  ]);
  const originalFetch = neonConfig.fetchFunction;
  t.after(() => { neonConfig.fetchFunction = originalFetch; });
  const mailgunEnvironment = ['MAILGUN_API_KEY', 'MAILGUN_DOMAIN', 'MAILGUN_FROM', 'SUBMISSION_NOTIFICATION_EMAIL']
    .map(name => [name, process.env[name]]);
  for (const [name] of mailgunEnvironment) delete process.env[name];
  t.after(() => {
    for (const [name, value] of mailgunEnvironment) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  neonConfig.fetchFunction = async (_url, options) => {
    const { query, params } = JSON.parse(options.body);
    if (query.startsWith('SELECT id::text, event')) {
      const rows = [...records].filter(([, record]) => record.status === 'approved')
        .map(([id, record]) => [id, JSON.stringify(record.event)]);
      return Response.json({ fields: [{ name: 'id', dataTypeID: 25 }, { name: 'event', dataTypeID: 3802 }], rows });
    }
    if (query.startsWith('INSERT INTO calendar_submissions')) {
      assert.equal(JSON.parse(params[0]).title, 'Dance');
      return Response.json({ fields: [{ name: 'id', dataTypeID: 25 }], rows: [['5']] });
    }
    assert.match(query, /WHERE id = \$\d+::bigint AND status = 'approved'/);
    const id = params.at(-1);
    const record = records.get(id);
    const updated = record?.status === 'approved';
    if (updated && query.includes('SET event =')) record.event = JSON.parse(params[0]);
    else if (updated && query.includes("SET status = 'rejected'")) record.status = 'rejected';
    else assert.ok(!updated, 'Unexpected database mutation');
    return Response.json({ fields: [{ name: 'id', dataTypeID: 20 }], rows: updated ? [[id]] : [] });
  };
  const admin = await token('admin');
  const visitor = await token('visitor');
  const savedSubmission = await handler(new Request('https://example.com/api/submissions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + visitor, 'content-type': 'application/json' },
    body: JSON.stringify(oneOff)
  }));
  assert.equal(savedSubmission.status, 201);
  assert.deepEqual(await savedSubmission.json(), {
    message: 'Submitted for review.',
    notificationWarning: 'The admin notification could not be sent. The submission was saved.'
  });
  const mutate = (method, id, bearer, body = oneOff, contentType = 'application/json') => handler(new Request(`https://example.com/api/events?id=${id}`, {
    method,
    headers: { ...(bearer ? { authorization: 'Bearer ' + bearer } : {}), 'content-type': contentType },
    ...(method === 'PUT' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {})
  }));
  for (const method of ['PUT', 'DELETE']) {
    assert.equal((await mutate(method, '1')).status, 401);
    assert.equal((await mutate(method, '1', visitor)).status, 401);
    assert.equal((await mutate(method, '0', admin)).status, 400);
    assert.equal((await mutate(method, '3', admin)).status, 404);
    assert.equal((await mutate(method, '4', admin)).status, 404);
    assert.equal((await mutate(method, '999', admin)).status, 404);
  }
  assert.equal((await mutate('PUT', '1', admin, oneOff, 'text/plain')).status, 415);
  assert.equal((await mutate('PUT', '1', admin, '{')).status, 400);
  assert.equal((await mutate('PUT', '1', admin, 'x'.repeat(12001))).status, 413);
  assert.equal((await mutate('PUT', '1', admin, { ...oneOff, date: 'invalid' })).status, 400);
  assert.equal((await mutate('PUT', '1', admin, { ...oneOff, title: 'Updated event' })).status, 200);
  assert.equal(records.get('1').event.title, 'Updated event');
  const weeklyUpdate = { ...oneOff, title: 'Updated series', recurring: true, weekday: 5, every: 2, from: '2027-02-26', until: '2027-05-01' };
  assert.equal((await mutate('PUT', '2', admin, weeklyUpdate)).status, 200);
  assert.deepEqual(records.get('2').event, validateEvent(weeklyUpdate));
  assert.equal((await mutate('DELETE', '2', admin)).status, 200);
  assert.equal(records.get('2').status, 'rejected');
  assert.deepEqual(records.get('2').event, validateEvent(weeklyUpdate));
  assert.equal((await mutate('DELETE', '2', admin)).status, 404);
  assert.equal((await mutate('PUT', '2', admin)).status, 404);
  const events = await (await handler(new Request('https://example.com/api/events'))).json();
  assert.deepEqual(events.map(event => event.eventId), ['1']);
  assert.equal(events[0].title, 'Updated event');
});

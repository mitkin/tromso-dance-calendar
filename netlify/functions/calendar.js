import { neon } from '@neondatabase/serverless';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import FormData from 'form-data';
import Mailgun from 'mailgun.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const error = (message, status) => json({ error: message }, status);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateEvent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid event.');
  const text = (name, max, required = false) => {
    const value = input[name] ?? '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error(`Invalid ${name}.`);
    return value.trim();
  };
  const date = (name, required = false) => {
    const value = text(name, 10, required);
    if (value && (!datePattern.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) throw new Error(`Invalid ${name}.`);
    return value;
  };
  const time = name => {
    const value = text(name, 5);
    if (value && !timePattern.test(value)) throw new Error(`Invalid ${name}.`);
    return value;
  };
  const event = {
    club: text('club', 80, true),
    title: text('title', 160, true),
    type: text('type', 30, true),
    venue: text('venue', 250),
    desc: text('desc', 4000),
    url: text('url', 1000),
    start: time('start'),
    end: time('end'),
    dances: input.dances
  };
  if (!['Social', 'Event'].includes(event.type)) throw new Error('Invalid type.');
  if (!Array.isArray(event.dances) || event.dances.length > 20 || event.dances.some(d => typeof d !== 'string' || !d.trim() || d.length > 60)) throw new Error('Invalid dances.');
  if (event.url) {
    try { if (!['http:', 'https:'].includes(new URL(event.url).protocol)) throw new Error(); }
    catch { throw new Error('Invalid url.'); }
  }
  if (input.recurring === true) {
    if (!Number.isInteger(input.weekday) || input.weekday < 0 || input.weekday > 6) throw new Error('Invalid weekday.');
    if (![1, 2].includes(input.every)) throw new Error('Invalid frequency.');
    event.weekday = input.weekday;
    event.every = input.every;
    event.from = date('from', input.every === 2);
    event.until = date('until');
    if (event.from && new Date(event.from + 'T00:00:00Z').getUTCDay() !== event.weekday) throw new Error('Start date must match the weekday.');
    if (event.until && event.from && event.until < event.from) throw new Error('End date must not precede start date.');
  } else if (input.recurring === false) {
    event.date = date('date', true);
    event.endDate = date('endDate');
    if (event.endDate && event.endDate < event.date) throw new Error('End date must not precede start date.');
  } else throw new Error('Invalid recurrence.');
  return event;
}

async function readEvent(request) {
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return { response: error('Expected JSON.', 415) };
  const raw = await request.text();
  if (raw.length > 12000) return { response: error('Submission too large.', 413) };
  try { return { event: validateEvent(JSON.parse(raw)) }; }
  catch (e) { return { response: error(e instanceof SyntaxError ? 'Invalid JSON.' : e.message, 400) }; }
}

async function sendSubmissionNotification(id, event, request) {
  const { MAILGUN_API_KEY, MAILGUN_DOMAIN, MAILGUN_FROM, SUBMISSION_NOTIFICATION_EMAIL } = process.env;
  if (!MAILGUN_API_KEY || !MAILGUN_DOMAIN || !MAILGUN_FROM || !SUBMISSION_NOTIFICATION_EMAIL) {
    throw new Error('Mailgun notification environment variables are not configured.');
  }
  const mailgun = new Mailgun(FormData);
  const client = mailgun.client({
    username: 'api',
    key: MAILGUN_API_KEY,
    url: process.env.MAILGUN_API_URL || 'https://api.mailgun.net'
  });
  const reviewUrl = new URL('/review/', request.url).href;
  const schedule = Number.isInteger(event.weekday)
    ? `Every ${event.every === 2 ? 'two weeks' : 'week'} on weekday ${event.weekday}`
    : `${event.date}${event.endDate ? ` to ${event.endDate}` : ''}`;
  const result = await client.messages.create(MAILGUN_DOMAIN, {
    from: MAILGUN_FROM,
    to: [SUBMISSION_NOTIFICATION_EMAIL],
    subject: 'New event submission for review',
    text: [
      `Submission #${id}: ${event.title}`,
      `Organizer: ${event.club}`,
      `Schedule: ${schedule}`,
      `Type: ${event.type}`,
      `Venue: ${event.venue || 'Not specified'}`,
      '',
      `Review submissions: ${reviewUrl}`
    ].join('\n')
  });
  console.info('Mailgun submission notification sent:', { submissionId: id, emailId: result.id });
}

let jwksUrl;
let jwks;
async function authenticatedUser(request) {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_JWKS_URL) throw new Error('Authentication is not configured.');
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  if (jwksUrl !== process.env.NEON_AUTH_JWKS_URL) {
    jwksUrl = process.env.NEON_AUTH_JWKS_URL;
    jwks = createRemoteJWKSet(new URL(jwksUrl));
  }
  try {
    const { payload } = await jwtVerify(authorization.slice(7), jwks, {
      issuer: new URL(process.env.NEON_AUTH_BASE_URL).origin,
      requiredClaims: ['sub', 'iat', 'exp']
    });
    return payload.role === 'authenticated' && typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch (e) {
    if (e.code?.startsWith('ERR_JWT') || e.code?.startsWith('ERR_JWS') || e.code === 'ERR_JOSE_ALG_NOT_ALLOWED' || e.code === 'ERR_JWKS_NO_MATCHING_KEY') return null;
    throw e;
  }
}

export default async function handler(request) {
  const path = new URL(request.url).pathname;
  try {
    if (path === '/api/config' && request.method === 'GET') {
      if (!process.env.NEON_AUTH_BASE_URL) throw new Error('Authentication is not configured.');
      return json({ authUrl: process.env.NEON_AUTH_BASE_URL });
    }
    if (path === '/api/permissions' && request.method === 'GET') {
      if (!process.env.CALENDAR_ADMIN_USER_ID) throw new Error('Admin authentication is not configured.');
      const user = await authenticatedUser(request);
      if (!user) return error('Sign in to check permissions.', 401);
      return json({ isAdmin: user === process.env.CALENDAR_ADMIN_USER_ID });
    }
    if (!process.env.DATABASE_URL) throw new Error('Database is not configured.');
    const sql = neon(process.env.DATABASE_URL);
    if (path === '/api/events' && request.method === 'GET') {
      const rows = await sql`SELECT id::text, event FROM calendar_submissions WHERE status = 'approved' ORDER BY id`;
      return json(rows.map(row => ({ ...row.event, eventId: row.id })));
    }
    if (path === '/api/organizers' && request.method === 'GET') {
      return json(await sql`SELECT id, name, color, url FROM organizers ORDER BY name`);
    }
    if (path === '/api/going' && request.method === 'GET') {
      const rows = await sql`SELECT event_id, count(*)::int AS n FROM going GROUP BY event_id`;
      return json(Object.fromEntries(rows.map(row => [row.event_id, row.n])));
    }
    if (path === '/api/going' && request.method === 'POST') {
      // Anonymous on purpose: one vote per browser, identified by a random client ID.
      const body = await request.json().catch(() => null);
      const match = typeof body?.eventId === 'string' && /^neon\|([1-9]\d{0,17})(\|\d{4}-\d{2}-\d{2})?$/.exec(body.eventId);
      const client = typeof body?.client === 'string' && /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.client);
      if (!match || !client || typeof body.going !== 'boolean') return error('Invalid attendance.', 400);
      if (body.going) {
        await sql`INSERT INTO going (event_id, client)
          SELECT ${body.eventId}, ${body.client}::uuid
          WHERE EXISTS (SELECT 1 FROM calendar_submissions WHERE id = ${match[1]}::bigint AND status = 'approved')
          ON CONFLICT DO NOTHING`;
      } else {
        await sql`DELETE FROM going WHERE event_id = ${body.eventId} AND client = ${body.client}::uuid`;
      }
      return json({ message: 'Attendance saved.' });
    }
    if (path === '/api/events' && ['PUT', 'DELETE'].includes(request.method)) {
      if (!process.env.CALENDAR_ADMIN_USER_ID) throw new Error('Admin authentication is not configured.');
      if (await authenticatedUser(request) !== process.env.CALENDAR_ADMIN_USER_ID) return error('Not authorized.', 401);
      const id = new URL(request.url).searchParams.get('id') || '';
      if (!/^[1-9]\d{0,17}$/.test(id)) return error('Invalid event ID.', 400);
      if (request.method === 'PUT') {
        const { event, response } = await readEvent(request);
        if (response) return response;
        const rows = await sql`UPDATE calendar_submissions SET event = ${JSON.stringify(event)}::jsonb WHERE id = ${id}::bigint AND status = 'approved' RETURNING id`;
        return rows.length ? json({ message: 'Event updated.' }) : error('Published event not found.', 404);
      }
      const rows = await sql`UPDATE calendar_submissions SET status = 'rejected' WHERE id = ${id}::bigint AND status = 'approved' RETURNING id`;
      return rows.length ? json({ message: 'Event removed from the calendar.' }) : error('Published event not found.', 404);
    }
    if (path === '/api/submissions' && request.method === 'POST') {
      if (!await authenticatedUser(request)) return error('Sign in to submit an event.', 401);
      const { event, response } = await readEvent(request);
      if (response) return response;
      const [submission] = await sql`INSERT INTO calendar_submissions (event) VALUES (${JSON.stringify(event)}::jsonb) RETURNING id::text`;
      try {
        await sendSubmissionNotification(submission.id, event, request);
        return json({ message: 'Submitted for review.' }, 201);
      } catch (e) {
        console.error('Submission saved, but Mailgun notification failed:', e);
        return json({
          message: 'Submitted for review.',
          notificationWarning: 'The admin notification could not be sent. The submission was saved.'
        }, 201);
      }
    }
    if (path === '/api/review' && ['GET', 'POST'].includes(request.method)) {
      if (!process.env.CALENDAR_ADMIN_USER_ID) throw new Error('Admin authentication is not configured.');
      if (await authenticatedUser(request) !== process.env.CALENDAR_ADMIN_USER_ID) return error('Not authorized.', 401);
      if (request.method === 'GET') {
        const rows = await sql`SELECT id::text, event, created_at FROM calendar_submissions WHERE status = 'pending' ORDER BY id LIMIT 100`;
        return json(rows);
      }
      const body = await request.json();
      if (!/^[1-9]\d{0,17}$/.test(body.id) || !['approved', 'rejected'].includes(body.status)) return error('Invalid review.', 400);
      const rows = await sql`UPDATE calendar_submissions SET status = ${body.status} WHERE id = ${body.id}::bigint AND status = 'pending' RETURNING id`;
      return rows.length ? json({ message: 'Review saved.' }) : error('Submission not found or already reviewed.', 404);
    }
    return error('Not found.', 404);
  } catch (e) {
    console.error('Calendar API error:', e);
    return error('The calendar service is unavailable. Please try again later.', 503);
  }
}

export const config = { path: ['/api/config', '/api/permissions', '/api/events', '/api/submissions', '/api/review', '/api/organizers', '/api/going'] };

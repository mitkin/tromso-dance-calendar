# Tromsø social dance calendar

A calendar combining socials from several dance organizers. Visitors can filter events,
mark themselves as going, and sign in to submit one-off or repeating events for review.
Approved submissions are stored in Neon Postgres.

## Setup on Netlify

1. Enable Neon Auth and add your Netlify site URL as a trusted origin.
   Follow Neon's [production checklist](https://neon.com/docs/auth/production-checklist).
   Configure Google OAuth for the branch using
   [Neon's OAuth guide](https://neon.com/docs/auth/guides/setup-oauth); production
   requires your own provider credentials. Facebook is not supported by Neon Auth.
2. Apply `schema.sql` to the Neon database. Test schema changes on a separate
   Neon branch before applying them to production.
3. Configure `DATABASE_URL`, `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL`
   as Netlify environment variables available to functions. Keep the database
   URL secret; never commit it. The Neon CLI writes these values to `.env.local`.
4. Deploy the site to Netlify. Create an account using the menu's email sign-in form.
   Find its user ID in Neon Auth and set `CALENDAR_ADMIN_USER_ID` to that exact ID
   in Netlify, then redeploy. Only that user can review submissions.
5. Add rate limiting or other abuse prevention for the submission endpoint
   before publishing the form. Submissions are not automatically moderated or deleted.

Use the menu to sign in or submit an event. The submission form is shown only after
sign-in. Existing email/password accounts can also submit. The menu shows Review
submissions only to the configured administrator.
Administrators can review pending submissions and manage all published Neon
events at `/review/`. They can also edit or remove a Neon event from its calendar
entry. Edits and removals affect the entire repeating series. Removing an event
unpublishes it and retains its record with status `rejected`; it cannot be
restored through the current interface.

All events, including weekly series, are approved rows in `calendar_submissions`.
Organizer names, colors and websites are rows in the `organizers` table. A new
organizer added through the form works right away, shown by its ID in gray; to
give it a name, color and website, run:

```sql
INSERT INTO organizers (id, name, color, url)
VALUES ('the-id-used-on-events', 'Display name', '#87cefa', 'https://example.com/');
```

The calendar's organizer and dance style filters are derived from ongoing and
upcoming events; the submit form offers choices from all published events. The
page title and "Buy me a coffee" link are in `index.html`.
New submissions require approval.

## Event submission email notifications

Add and verify a Mailgun sending domain (a dedicated subdomain such as
`mail.example.com` is recommended), publish the DNS records Mailgun provides,
and create a sending API key for that domain. Set the environment variables
`MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_FROM` and
`SUBMISSION_NOTIFICATION_EMAIL` in Netlify, available to functions. Set
`MAILGUN_API_URL` to `https://api.eu.mailgun.net` if the Mailgun domain is in
the EU region; otherwise the default is `https://api.mailgun.net`. Keep API
keys secret and never commit them. Each new submission then triggers a
plain-text alert to `SUBMISSION_NOTIFICATION_EMAIL` with the event details and
review link. If the email send fails, the submission remains saved and the
submitter sees a warning; the failure is logged by the function.

## Show how many are going
Counts are anonymous: one vote per browser, stored in the `going` table in Neon
and served by `/api/going`. Votes are not verified, so counts can be inflated by
someone determined; treat them as a guide.

## Test locally

Run `npm install`, `npm test` and `npm run build`. Use Netlify's local development
server (`npx netlify dev`) for the API functions, with the environment variables above in `.env.local`.
Opening `index.html` directly does not run the API or bundled sign-in code.

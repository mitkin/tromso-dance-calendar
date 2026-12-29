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

Existing weekly and one-off entries remain in `data.js`; this version does not
migrate them to Neon. Organizer names, colors and websites are also configured
there. The calendar's organizer and dance style filters, and the submission
form's choices, come only from published Neon events, so organizers and styles
used only in `data.js` appear on events without a filter. The form also allows
adding new organizers and styles.
New submissions are stored separately and require approval. Events in `data.js`
cannot be edited or removed through the administrator interface.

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

## Show how many are going (optional)
Counts are anonymous: one vote per browser, stored in a free [Supabase](https://supabase.com) project.
1. Create a Supabase project. In the SQL editor run:
   ```sql
   create table going(event_id text not null check (length(event_id) <= 300), client_id uuid not null, primary key (event_id, client_id));
   alter table going enable row level security;
   create view going_counts as select event_id, count(*)::int as n from going group by event_id;
   grant select on going_counts to anon;
   create function set_going(p_event text, p_client uuid, p_going boolean) returns void
   language plpgsql security definer set search_path = public as $$
   begin
     if length(p_event) > 300 then return; end if;
     if p_going then insert into going values (p_event, p_client) on conflict do nothing;
     else delete from going where event_id = p_event and client_id = p_client; end if;
   end $$;
   revoke all on function set_going(text, uuid, boolean) from public;
   grant execute on function set_going(text, uuid, boolean) to anon;
   ```
2. Under Project Settings > API, copy the project URL and the `anon` public key into `supabase` in `data.js`.
3. Commit and push. Never put the `service_role` key in this repository.

Votes are not verified, so counts can be inflated by someone determined; treat them as a guide.

## Test locally

Run `npm install`, `npm test` and `npm run build`. Use Netlify's local development
server (`npx netlify dev`) for the API functions, with the environment variables above in `.env.local`.
Opening `index.html` directly does not run the API or bundled sign-in code.

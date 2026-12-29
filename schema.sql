CREATE TABLE IF NOT EXISTS calendar_submissions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Display details for the organizer ids used in events.
CREATE TABLE IF NOT EXISTS organizers (
  id text PRIMARY KEY,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#888888',
  url text NOT NULL DEFAULT ''
);

-- One row per browser that marked an event (or one occurrence of a series) as going.
CREATE TABLE IF NOT EXISTS going (
  event_id text NOT NULL,
  client uuid NOT NULL,
  PRIMARY KEY (event_id, client)
);

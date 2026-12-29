-- Run as the database owner, not as the public application role.
BEGIN;

CREATE TABLE IF NOT EXISTS public.inquiries (
  request_id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  intent text NOT NULL CHECK (intent IN ('channel','gift','experience','industry','product','report','support')),
  contact text NOT NULL CHECK (length(contact) BETWEEN 1 AND 120),
  city text NOT NULL DEFAULT '' CHECK (length(city) <= 40),
  message text NOT NULL DEFAULT '' CHECK (length(message) <= 600),
  created_at timestamptz NOT NULL DEFAULT now(),
  consent_version text NOT NULL DEFAULT 'v1',
  notified_at timestamptz,
  mail_attempts smallint NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inquiries_mail_due
  ON public.inquiries (next_attempt_at) WHERE notified_at IS NULL AND mail_attempts < 6;

CREATE INDEX IF NOT EXISTS inquiries_created ON public.inquiries (created_at DESC);

COMMIT;

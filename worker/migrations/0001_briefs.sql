CREATE TABLE briefs (
  id          TEXT PRIMARY KEY,   -- made by the visitor's browser, so a retried send is saved once
  created_at  TEXT NOT NULL,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  phone       TEXT NOT NULL DEFAULT '',
  business    TEXT NOT NULL DEFAULT '',
  website     TEXT NOT NULL DEFAULT '',
  message     TEXT NOT NULL,
  notified_at TEXT,               -- when the email to the inbox was accepted; empty while it is still waiting
  attempts    INTEGER NOT NULL DEFAULT 0,
  last_error  TEXT
);
CREATE INDEX briefs_waiting ON briefs (attempts, created_at) WHERE notified_at IS NULL;

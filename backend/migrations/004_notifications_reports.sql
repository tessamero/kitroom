CREATE TABLE notification_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  settings TEXT NOT NULL DEFAULT '{}',
  signature_template TEXT,
  webhook_url TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE message_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  template_key TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_by INTEGER,
  updated_at TEXT NOT NULL,
  UNIQUE (org_id, template_key)
);

CREATE TABLE saved_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  created_by INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  definition TEXT NOT NULL,
  created_at TEXT NOT NULL
);

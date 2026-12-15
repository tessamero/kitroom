CREATE TABLE organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'standard',
  status TEXT NOT NULL DEFAULT 'active',
  join_code TEXT NOT NULL,
  support_email TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  cost_center TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id INTEGER NOT NULL REFERENCES organizations(id),
  department_id INTEGER REFERENCES departments(id),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee',
  status TEXT NOT NULL DEFAULT 'active',
  title TEXT,
  phone TEXT,
  location TEXT,
  avatar_path TEXT,
  reset_code TEXT,
  reset_requested_at TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  token_id TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX idx_users_org ON users(org_id);
CREATE INDEX idx_departments_org ON departments(org_id);
CREATE INDEX idx_sessions_token ON sessions(token_id);

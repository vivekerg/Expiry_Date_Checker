-- Production Postgres / Supabase-compatible schema for Expiry Date Checker

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'default',
  name TEXT NOT NULL,
  brand_notes TEXT,
  category TEXT NOT NULL CHECK (category IN ('Groceries', 'Dairy', 'Medicines', 'Cosmetics', 'Pantry', 'Other')),
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  purchase_date DATE,
  expiry_date DATE NOT NULL,
  storage_location TEXT NOT NULL CHECK (storage_location IN ('Fridge', 'Freezer', 'Pantry', 'Cabinet')),
  reminder_offsets INTEGER[] NOT NULL DEFAULT ARRAY[7, 3, 1],
  image_url TEXT,
  barcode TEXT,
  snoozed_until TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'consumed')),
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_user_expiry
  ON products (user_id, status, expiry_date);

CREATE TABLE IF NOT EXISTS reminder_logs (
  id TEXT PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  expiry_date DATE NOT NULL,
  offset_days INTEGER NOT NULL,
  days_remaining_at_trigger INTEGER NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  urgency TEXT NOT NULL CHECK (urgency IN ('soon', 'critical', 'expired')),
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read BOOLEAN NOT NULL DEFAULT FALSE,
  push_sent BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_unread
  ON reminder_logs (read, triggered_at DESC);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  default_reminder_offsets INTEGER[] NOT NULL DEFAULT ARRAY[7, 3, 1],
  include_expiry_day_alert BOOLEAN NOT NULL DEFAULT TRUE,
  quiet_hours_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
  quiet_hours_end TEXT NOT NULL DEFAULT '07:30',
  date_format TEXT NOT NULL DEFAULT 'MMM D, YYYY',
  browser_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  email_digest_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  email_digest_address TEXT NOT NULL DEFAULT '',
  email_digest_time TEXT NOT NULL DEFAULT '08:00',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

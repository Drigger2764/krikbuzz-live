-- Supabase Migration: basic_tables
-- Migration generated: 2026-12-26

-- Up section: run when applying this migration

-- Create users table with RLS
CREATE TABLE IF NOT EXISTS users (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS on users
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Create predictions table
CREATE TABLE IF NOT EXISTS predictions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id UUID REFERENCES users(id),
  game TEXT NOT NULL,
  innings INTEGER NOT NULL,
  over INTEGER NOT NULL,
  bucket TEXT NOT NULL,
  predicted_runs INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  UNIQUE(match_id, user_id, game, innings, over)
);

-- Enable RLS on predictions
ALTER TABLE predictions ENABLE ROW LEVEL SECURITY;

-- Create chat_messages table
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id UUID REFERENCES users(id),
  text TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS on chat_messages
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

-- Create audit_log table
CREATE TABLE IF NOT EXISTS audit_log (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  actor UUID REFERENCES users(id),
  action TEXT NOT NULL,
  meta JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS on audit_log
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- Create signup_events table
CREATE TABLE IF NOT EXISTS signup_events (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  ip_hash TEXT,
  user_agent TEXT
);

-- Enable RLS on signup_events
ALTER TABLE signup_events ENABLE ROW LEVEL SECURITY;

-- Create matches table
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  demo BOOLEAN DEFAULT false,
  status TEXT DEFAULT 'live',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS on matches
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;

-- Create balls table (simulator data)
CREATE TABLE IF NOT EXISTS balls (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  match_id TEXT NOT NULL,
  seq BIGINT NOT NULL,
  over INTEGER NOT NULL,
  ball INTEGER NOT NULL,
  batter TEXT,
  bowler TEXT,
  runs_scored INTEGER DEFAULT 0,
  is_wicket BOOLEAN DEFAULT false,
  wicket_type TEXT,
  shot_zone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS on balls
ALTER TABLE balls ENABLE ROW LEVEL SECURITY;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_balls_match_id_seq ON balls(match_id, seq);
CREATE INDEX IF NOT EXISTS idx_predictions_match_user ON predictions(match_id, user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_match ON chat_messages(match_id, created_at);
CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users(lower(email));
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_signup_events_user ON signup_events(user_id);
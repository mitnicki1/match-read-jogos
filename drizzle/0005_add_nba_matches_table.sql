CREATE TABLE nba_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_key TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  kickoff TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  note TEXT,
  source_url TEXT,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_key TEXT NOT NULL UNIQUE,
  league TEXT NOT NULL,
  date TEXT NOT NULL,
  kickoff TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  note TEXT,
  source_url TEXT,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

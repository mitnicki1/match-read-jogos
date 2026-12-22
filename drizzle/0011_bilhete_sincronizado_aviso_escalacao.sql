CREATE TABLE ticket_selections (
  scope TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE ticket_picks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL,
  pick_id TEXT NOT NULL,
  sport TEXT NOT NULL,
  match_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  kickoff TEXT NOT NULL,
  league TEXT NOT NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  team TEXT NOT NULL,
  team_name TEXT NOT NULL,
  player_name TEXT NOT NULL,
  position TEXT,
  stat TEXT NOT NULL,
  stat_label TEXT NOT NULL,
  side TEXT NOT NULL,
  line REAL NOT NULL,
  average REAL NOT NULL,
  sequence TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  lineup_notified_at INTEGER,
  lineup_notified_status TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX ticket_picks_scope_pick ON ticket_picks (scope, pick_id);
--> statement-breakpoint
CREATE INDEX ticket_picks_scope_date ON ticket_picks (scope, date);

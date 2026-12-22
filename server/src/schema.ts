// One row per match. The full top-5 tables for both teams live in `payload`
// as JSON (shape validated by the zod schemas in actions.ts): the UI always
// renders a whole match at once, so there is nothing to join or filter below
// match level. `date` is the local (America/Sao_Paulo) calendar date of the
// match as YYYY-MM-DD and `kickoff` the published local time string ("14h30").

import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const matches = sqliteTable("matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  matchKey: text("match_key").notNull().unique(),
  league: text("league").notNull(),
  date: text("date").notNull(),
  kickoff: text("kickoff").notNull(),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  note: text("note"),
  sourceUrl: text("source_url"),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // When the pre-match lineup check (official XI, ~1h before kickoff) last
  // confirmed this match's unavailable players and replacements; null while
  // the check has not confirmed this match yet.
  lineupCheckedAt: integer("lineup_checked_at", { mode: "timestamp_ms" }),
});

// NBA (user approval 2026-12-17, modelo "NBA Linha 6" aplicado no app
// real): one row per NBA game, same shape as `matches` minus the
// league/lineup columns. The full player lines for both teams — each
// player's last-10 sequence in the seven game-page markets (pontos,
// assistências, rebotes, tentativas de 3, tentativas de 2, 3
// convertidos, 2 convertidos) plus, when collected, the
// Melhores-tab-only faltas pessoais and lances livres convertidos
// sequences of the same games (2026-12-19; absent on older rows
// until backfilled) and the minutes played in those same
// games aligned index by index (optional `minutes`; older payloads
// without it stay valid), the unavailable player's probable substitute and each
// team's points per game — live in `payload` as JSON (shape validated
// by the zod schemas in actions.ts). Until the first real collection
// lands, listNbaMatches serves the approved prototype's example game,
// marked as example and never stored; the first saveNbaMatchData call
// replaces it.
export const nbaMatches = sqliteTable("nba_matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  matchKey: text("match_key").notNull().unique(),
  date: text("date").notNull(),
  kickoff: text("kickoff").notNull(),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  note: text("note"),
  sourceUrl: text("source_url"),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Bilhete sincronizado (user order, 2026-12-20: "Ativa esse aviso do
// bilhete" — a seleção deixou de ficar só no aparelho para o aviso
// automático no chat quando a escalação oficial sair). One selection
// per scope: "principal" is the user's real ticket; any other scope
// is an isolated namespace (tests use their own and never touch the
// real selection). `revision` is the optimistic-concurrency counter
// the client sends back as baseRevision so deletions/clear propagate
// and a stale device merges instead of overwriting.
export const ticketSelections = sqliteTable("ticket_selections", {
  scope: text("scope").primaryKey(),
  revision: integer("revision").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One row per ticket leg (perna), in the user's order (sort_order).
// The leg is a snapshot of what he picked — sport, match, teams,
// date/kickoff, player, market, line and side — plus the average and
// sequence the panel shows. `lineup_notified_at`/`_status` record
// that the automatic chat alert for this leg's official lineup was
// already sent (titular/banco/fora), so it never repeats; a leg
// added after its match's lineup was checked starts unnotified and
// is picked up by listTicketLineupAlerts.
export const ticketPicks = sqliteTable(
  "ticket_picks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    scope: text("scope").notNull(),
    pickId: text("pick_id").notNull(),
    sport: text("sport", { enum: ["futebol", "nba"] }).notNull(),
    matchId: integer("match_id").notNull(),
    date: text("date").notNull(),
    kickoff: text("kickoff").notNull(),
    league: text("league").notNull(),
    homeTeam: text("home_team").notNull(),
    awayTeam: text("away_team").notNull(),
    team: text("team", { enum: ["home", "away"] }).notNull(),
    teamName: text("team_name").notNull(),
    playerName: text("player_name").notNull(),
    position: text("position"),
    stat: text("stat").notNull(),
    statLabel: text("stat_label").notNull(),
    side: text("side", { enum: ["over", "under"] }).notNull(),
    line: real("line").notNull(),
    average: real("average").notNull(),
    sequence: text("sequence").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    lineupNotifiedAt: integer("lineup_notified_at", {
      mode: "timestamp_ms",
    }),
    lineupNotifiedStatus: text("lineup_notified_status"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("ticket_picks_scope_pick").on(table.scope, table.pickId),
    index("ticket_picks_scope_date").on(table.scope, table.date),
  ],
);

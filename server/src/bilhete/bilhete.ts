// Bilhete sincronizado: seleção salva no servidor, leitura e
// gravação das pernas e classificação titular/banco/fora.

import { z, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "../schema";

// ---------------------------------------------------------------------
// Bilhete sincronizado + aviso de escalação (user order, 2026-12-20:
// "Ativa esse aviso do bilhete" — tudo automatizado, sem passo manual).
// The selection used to live only on the device; now the client syncs
// it here on every add/remove/clear/line/side change and on open
// (merge-safe: a first sync never zeroes what is saved on the device,
// and an empty server answer never erases the local selection), so
// the official-lineup flow can read the legs server-side and warn in
// chat, per leg, titular / banco / fora da relação. Scope "principal"
// is the user's real ticket; any other scope is an isolated namespace
// (tests use their own scope and never touch the real selection).
export const ticketScope = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,39}$/)
  .optional();

export const ticketPickInput = z.object({
  id: z.string().min(1).max(300),
  sport: z.enum(["futebol", "nba"]).optional(),
  side: z.enum(["over", "under"]).optional(),
  matchId: z.number().int().min(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kickoff: z.string().min(1).max(12),
  league: z.string().min(1).max(60),
  homeTeam: z.string().min(1).max(60),
  awayTeam: z.string().min(1).max(60),
  team: z.enum(["home", "away"]),
  teamName: z.string().min(1).max(60),
  playerName: z.string().min(1).max(80),
  position: z.string().min(1).max(40).nullable().optional(),
  stat: z.string().min(1).max(40),
  statLabel: z.string().min(1).max(60),
  line: z.number().min(0).max(100),
  average: z.number().min(0).max(100),
  sequence: z.array(z.number().min(0).max(100)).max(10),
});

export const ticketPickView = ticketPickInput.extend({
  sport: z.enum(["futebol", "nba"]),
  side: z.enum(["over", "under"]),
  position: z.string().nullable(),
});

type TicketPickInput = z.infer<typeof ticketPickInput>;
export type TicketPickView = z.infer<typeof ticketPickView>;

export const ticketLineupStatus = z.enum(["titular", "banco", "fora", "duvida"]);
export type TicketLineupStatus = z.infer<typeof ticketLineupStatus>;

export function normalizeTicketPick(pick: TicketPickInput): TicketPickView {
  return {
    ...pick,
    sport: pick.sport ?? "futebol",
    side: pick.side ?? "over",
    position: pick.position ?? null,
  };
}

export function dedupeTicketPicks(picks: TicketPickView[]): TicketPickView[] {
  const byId = new Map<string, TicketPickView>();
  const order: string[] = [];
  for (const pick of picks) {
    if (!byId.has(pick.id)) order.push(pick.id);
    byId.set(pick.id, pick);
  }
  return order
    .map((id) => byId.get(id))
    .filter((p): p is TicketPickView => p !== undefined);
}

export async function loadTicketSelection(
  ctx: Ctx,
  scope: string,
): Promise<{ revision: number; picks: TicketPickView[] }> {
  const db = ctx.db<typeof schema>();
  const sel = await db
    .select()
    .from(schema.ticketSelections)
    .where(eq(schema.ticketSelections.scope, scope));
  const rows = await db
    .select()
    .from(schema.ticketPicks)
    .where(eq(schema.ticketPicks.scope, scope))
    .orderBy(asc(schema.ticketPicks.sortOrder), asc(schema.ticketPicks.id));
  return {
    revision: sel[0]?.revision ?? 0,
    picks: rows.map((row) => ({
      id: row.pickId,
      sport: row.sport,
      side: row.side,
      matchId: row.matchId,
      date: row.date,
      kickoff: row.kickoff,
      league: row.league,
      homeTeam: row.homeTeam,
      awayTeam: row.awayTeam,
      team: row.team,
      teamName: row.teamName,
      playerName: row.playerName,
      position: row.position,
      stat: row.stat,
      statLabel: row.statLabel,
      line: row.line,
      average: row.average,
      sequence: JSON.parse(row.sequence) as number[],
    })),
  };
}

// Replaces a scope's legs, preserving each surviving leg's
// already-sent lineup alert (same pick id = same player/match, so a
// line tweak after the alert does not re-alert; a brand-new leg
// starts unnotified and is picked up by listTicketLineupAlerts).
export async function storeTicketPicks(
  ctx: Ctx,
  scope: string,
  picks: TicketPickView[],
  revision: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select({
      pickId: schema.ticketPicks.pickId,
      lineupNotifiedAt: schema.ticketPicks.lineupNotifiedAt,
      lineupNotifiedStatus: schema.ticketPicks.lineupNotifiedStatus,
      createdAt: schema.ticketPicks.createdAt,
    })
    .from(schema.ticketPicks)
    .where(eq(schema.ticketPicks.scope, scope));
  const kept = new Map(existing.map((row) => [row.pickId, row]));
  const now = new Date();
  await db
    .delete(schema.ticketPicks)
    .where(eq(schema.ticketPicks.scope, scope));
  if (picks.length > 0) {
    await db.insert(schema.ticketPicks).values(
      picks.map((pick, i) => ({
        scope,
        pickId: pick.id,
        sport: pick.sport,
        matchId: pick.matchId,
        date: pick.date,
        kickoff: pick.kickoff,
        league: pick.league,
        homeTeam: pick.homeTeam,
        awayTeam: pick.awayTeam,
        team: pick.team,
        teamName: pick.teamName,
        playerName: pick.playerName,
        position: pick.position,
        stat: pick.stat,
        statLabel: pick.statLabel,
        side: pick.side,
        line: pick.line,
        average: pick.average,
        sequence: JSON.stringify(pick.sequence),
        sortOrder: i,
        lineupNotifiedAt: kept.get(pick.id)?.lineupNotifiedAt ?? null,
        lineupNotifiedStatus:
          kept.get(pick.id)?.lineupNotifiedStatus ?? null,
        createdAt: kept.get(pick.id)?.createdAt ?? now,
        updatedAt: now,
      })),
    );
  }
  const sel = await db
    .select({ scope: schema.ticketSelections.scope })
    .from(schema.ticketSelections)
    .where(eq(schema.ticketSelections.scope, scope));
  if (sel[0]) {
    await db
      .update(schema.ticketSelections)
      .set({ revision, updatedAt: now })
      .where(eq(schema.ticketSelections.scope, scope));
  } else {
    await db
      .insert(schema.ticketSelections)
      .values({ scope, revision, updatedAt: now });
  }
}

// Accent/case-insensitive name key for crossing a leg with the
// official XI/bench lists and with the saved match lines.
function ticketNameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Same player under a fuller/shorter name form ("Éderson" x
// "Éderson dos Santos", "J. Bogle" x "Jayden Bogle"): equal keys, or
// one token list is the other's tail/head with the surname equal and
// the first token equal or an initial of it. Never matches on
// surname alone when both first names are spelled out and differ.
export function ticketSamePlayer(a: string, b: string): boolean {
  const ka = ticketNameKey(a);
  const kb = ticketNameKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const ta = ka.split(" ");
  const tb = kb.split(" ");
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const shortFirst = short[0] ?? "";
  const longFirst = long[0] ?? "";
  const surname = short[short.length - 1] ?? "";
  if (!long.includes(surname)) return false;
  if (short.length === 1) return true;
  return (
    shortFirst === longFirst ||
    (shortFirst.length === 1 && longFirst.startsWith(shortFirst)) ||
    (longFirst.length === 1 && shortFirst.startsWith(longFirst))
  );
}

export function ticketTeamKey(name: string): string {
  return ticketNameKey(name);
}

export function ticketPickMatchesGame(
  pick: TicketPickView,
  game: {
    matchId?: number;
    date?: string;
    homeTeam?: string;
    awayTeam?: string;
  },
): boolean {
  if (game.matchId !== undefined && pick.matchId === game.matchId)
    return true;
  return (
    game.date !== undefined &&
    game.homeTeam !== undefined &&
    game.awayTeam !== undefined &&
    pick.date === game.date &&
    ticketTeamKey(pick.homeTeam) === ticketTeamKey(game.homeTeam) &&
    ticketTeamKey(pick.awayTeam) === ticketTeamKey(game.awayTeam)
  );
}

export const ticketGameFilter = {
  matchId: z.number().int().min(0).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  homeTeam: z.string().min(1).max(60).optional(),
  awayTeam: z.string().min(1).max(60).optional(),
};

export function requireTicketGame(game: {
  matchId?: number;
  date?: string;
  homeTeam?: string;
  awayTeam?: string;
}): void {
  if (
    game.matchId === undefined &&
    !(game.date && game.homeTeam && game.awayTeam)
  ) {
    throw new Error(
      "Informe o jogo: matchId, ou date + homeTeam + awayTeam.",
    );
  }
}

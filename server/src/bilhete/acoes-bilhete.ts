// Ações publicadas do bilhete sincronizado e dos alertas de
// escalação das pernas.

import { defineAction, z } from "@hatch/space-sdk";
import { and, asc, eq } from "drizzle-orm";
import {
  dedupeTicketPicks,
  loadTicketSelection,
  normalizeTicketPick,
  requireTicketGame,
  storeTicketPicks,
  ticketGameFilter,
  ticketLineupStatus,
  ticketPickInput,
  ticketPickMatchesGame,
  ticketPickView,
  ticketSamePlayer,
  ticketScope,
  ticketTeamKey,
  type TicketLineupStatus,
  type TicketPickView,
} from "./bilhete";
import * as schema from "../schema";

export const syncTicket = defineAction({
    description:
      "Syncs the user's ticket (bilhete) selection to the server so the official-lineup flow can warn in chat per leg (titular/banco/fora). The client calls it automatically on open (mode 'merge': union of device + server, never zeroing the device selection on a first sync; deletedPickIds carries legs removed before the first sync finished) and on every add/remove/clear/line/side change (mode 'replace' with baseRevision: exact selection, deletions and clear propagate; a stale baseRevision merges instead of overwriting). Scope defaults to 'principal' (the real ticket); any other scope is an isolated namespace for tests. Returns the merged selection and its revision, which the client adopts and sends back as baseRevision next time. Each leg carries sport, matchId, date, kickoff, league, homeTeam, awayTeam, team, teamName, playerName, position, stat, statLabel, side ('over' = Mais de, 'under' = Menos de), line, average and sequence.",
    request: z.object({
      scope: ticketScope,
      mode: z.enum(["merge", "replace"]).optional(),
      baseRevision: z.number().int().min(0).nullable().optional(),
      deletedPickIds: z.array(z.string().min(1).max(300)).max(100).optional(),
      picks: z.array(ticketPickInput).max(100),
    }),
    response: z.object({
      scope: z.string(),
      revision: z.number(),
      picks: z.array(ticketPickView),
    }),
    async handler(ctx, args) {
      const scope = args.scope ?? "principal";
      const incoming = dedupeTicketPicks(args.picks.map(normalizeTicketPick));
      const current = await loadTicketSelection(ctx, scope);
      const base = args.baseRevision ?? null;
      let final: TicketPickView[];
      if (
        args.mode === "replace" &&
        (base === null || base === current.revision)
      ) {
        final = incoming;
      } else if (base !== null && base === current.revision) {
        // Device is up to date with the server: its selection is
        // authoritative (offline deletions/clear included).
        final = incoming;
      } else {
        // First sync ever (base null) or a stale device: union.
        // Conflicts: the device wins on a first sync (its saved
        // selection is never lost), the server wins when stale.
        const deleted = new Set(args.deletedPickIds ?? []);
        const serverOnly = current.picks.filter(
          (p) =>
            !deleted.has(p.id) && !incoming.some((q) => q.id === p.id),
        );
        if (base === null) {
          final = [...incoming, ...serverOnly];
        } else {
          const incomingOnly = incoming.filter(
            (p) => !current.picks.some((q) => q.id === p.id),
          );
          final = [
            ...current.picks.filter((p) => !deleted.has(p.id)),
            ...incomingOnly,
          ];
        }
      }
      final = dedupeTicketPicks(final);
      const changed =
        JSON.stringify(final) !== JSON.stringify(current.picks);
      const revision = changed ? current.revision + 1 : current.revision;
      if (changed) {
        await storeTicketPicks(ctx, scope, final, revision);
      }
      return { scope, revision, picks: final };
    },
});

export const listTicketPicks = defineAction({
    description:
      "Lists the synced ticket (bilhete) legs, in the user's order, optionally filtered by sport, date or match (matchId, or date + homeTeam + awayTeam). Scope defaults to 'principal' (the real ticket); other scopes are isolated test namespaces. Each leg: sport, matchId, date, kickoff, league, homeTeam, awayTeam, team, teamName, playerName, position, stat, statLabel, side ('over' = Mais de, 'under' = Menos de), line, average, sequence.",
    request: z.object({
      scope: ticketScope,
      sport: z.enum(["futebol", "nba"]).optional(),
      ...ticketGameFilter,
    }),
    response: z.object({
      scope: z.string(),
      revision: z.number(),
      picks: z.array(ticketPickView),
    }),
    async handler(ctx, args) {
      const scope = args.scope ?? "principal";
      const { revision, picks } = await loadTicketSelection(ctx, scope);
      const hasGame =
        args.matchId !== undefined ||
        (args.date !== undefined &&
          args.homeTeam !== undefined &&
          args.awayTeam !== undefined);
      return {
        scope,
        revision,
        picks: picks.filter(
          (pick) =>
            (args.sport === undefined || pick.sport === args.sport) &&
            (args.date === undefined || pick.date === args.date) &&
            (!hasGame || ticketPickMatchesGame(pick, args)),
        ),
      };
    },
});

export const listTicketPicksForMatch = defineAction({
    description:
      "Lists the synced football ticket legs of ONE match (by matchId, or date + homeTeam + awayTeam) for the official-lineup check: playerName, team, stat/statLabel, side and line per leg, so each chosen player can be classified titular, banco or fora da relação against the official XI. Scope defaults to 'principal' (the real ticket); other scopes are isolated test namespaces.",
    request: z.object({
      scope: ticketScope,
      sport: z.enum(["futebol", "nba"]).optional(),
      ...ticketGameFilter,
    }),
    response: z.object({
      scope: z.string(),
      picks: z.array(ticketPickView),
    }),
    async handler(ctx, args) {
      requireTicketGame(args);
      const scope = args.scope ?? "principal";
      const { picks } = await loadTicketSelection(ctx, scope);
      return {
        scope,
        picks: picks.filter(
          (pick) =>
            pick.sport === (args.sport ?? "futebol") &&
            ticketPickMatchesGame(pick, args),
        ),
      };
    },
});

export const classifyTicketPicksForMatch = defineAction({
    description:
      "Classifies each synced football ticket leg of one match (matchId, or date + homeTeam + awayTeam) against the OFFICIAL lineup lists: pass homeStarters/homeBench/awayStarters/awayBench exactly as published; returns every leg with status 'titular' (in the XI), 'banco' (among the substitutes) or 'fora' (in neither list — fora da relação). Name matching is accent/case-insensitive and tolerates fuller/shorter name forms. Scope defaults to 'principal'; other scopes are isolated test namespaces. This only reads the ticket — it never changes the selection.",
    request: z.object({
      scope: ticketScope,
      ...ticketGameFilter,
      homeStarters: z.array(z.string().min(1).max(80)).max(30),
      homeBench: z.array(z.string().min(1).max(80)).max(30),
      awayStarters: z.array(z.string().min(1).max(80)).max(30),
      awayBench: z.array(z.string().min(1).max(80)).max(30),
    }),
    response: z.object({
      scope: z.string(),
      picks: z.array(
        z.object({
          pick: ticketPickView,
          status: z.enum(["titular", "banco", "fora"]),
        }),
      ),
    }),
    async handler(ctx, args) {
      requireTicketGame(args);
      const scope = args.scope ?? "principal";
      const { picks } = await loadTicketSelection(ctx, scope);
      const legs = picks.filter(
        (pick) =>
          pick.sport === "futebol" && ticketPickMatchesGame(pick, args),
      );
      return {
        scope,
        picks: legs.map((pick) => {
          const starters =
            pick.team === "home" ? args.homeStarters : args.awayStarters;
          const bench =
            pick.team === "home" ? args.homeBench : args.awayBench;
          const status = starters.some((name) =>
            ticketSamePlayer(name, pick.playerName),
          )
            ? ("titular" as const)
            : bench.some((name) => ticketSamePlayer(name, pick.playerName))
              ? ("banco" as const)
              : ("fora" as const);
          return { pick, status };
        }),
      };
    },
});

export const listTicketLineupAlerts = defineAction({
    description:
      "Lists football ticket legs whose match's official lineup was already confirmed (lineupCheckedAt set by the ~1h check) and whose automatic chat alert was NOT sent yet, each classified from the saved match lines: 'titular' (listed with no situação mark), 'banco' (marked Banco), 'fora' (lesionado/suspenso/indisponível or no longer in the saved lists — fora da relação) or 'duvida'. The lineup flow sends ONE chat message per match covering every leg (titular included — the user asked to be told banco ou não) and then calls markTicketLineupAlertsNotified so nothing repeats. A leg added after its match was checked appears here too. Scope defaults to 'principal'; other scopes are isolated test namespaces.",
    request: z.object({ scope: ticketScope }),
    response: z.object({
      scope: z.string(),
      alerts: z.array(
        z.object({
          pick: ticketPickView,
          status: ticketLineupStatus,
          matchId: z.number(),
          league: z.string(),
          date: z.string(),
          kickoff: z.string(),
          homeTeam: z.string(),
          awayTeam: z.string(),
          lineupCheckedAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const scope = args.scope ?? "principal";
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.ticketPicks)
        .where(eq(schema.ticketPicks.scope, scope))
        .orderBy(asc(schema.ticketPicks.sortOrder), asc(schema.ticketPicks.id));
      const pending = rows.filter(
        (row) => row.sport === "futebol" && row.lineupNotifiedAt === null,
      );
      if (pending.length === 0) return { scope, alerts: [] };
      const matchRows = await db.select().from(schema.matches);
      const checked = matchRows.filter((m) => m.lineupCheckedAt !== null);
      const alerts: {
        pick: TicketPickView;
        status: TicketLineupStatus;
        matchId: number;
        league: string;
        date: string;
        kickoff: string;
        homeTeam: string;
        awayTeam: string;
        lineupCheckedAt: string;
      }[] = [];
      for (const row of pending) {
        const pick: TicketPickView = {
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
        };
        const match =
          checked.find((m) => m.id === pick.matchId) ??
          checked.find(
            (m) =>
              m.date === pick.date &&
              ticketTeamKey(m.homeTeam) === ticketTeamKey(pick.homeTeam) &&
              ticketTeamKey(m.awayTeam) === ticketTeamKey(pick.awayTeam),
          );
        if (!match || !match.lineupCheckedAt) continue;
        const payload = JSON.parse(match.payload) as {
          home: Record<string, unknown>;
          away: Record<string, unknown>;
        };
        const teamLines = payload[pick.team];
        const reasons = new Set<string>();
        let found = false;
        for (const list of Object.values(teamLines)) {
          if (!Array.isArray(list)) continue;
          for (const line of list as {
            name?: string;
            unavailableReason?: string | null;
            substitute?: {
              name?: string;
              unavailableReason?: string | null;
            } | null;
          }[]) {
            if (
              line.name &&
              ticketSamePlayer(line.name, pick.playerName)
            ) {
              found = true;
              if (line.unavailableReason)
                reasons.add(line.unavailableReason);
              else if (line.substitute) reasons.add("indisponivel");
            }
            const sub = line.substitute;
            if (sub?.name && ticketSamePlayer(sub.name, pick.playerName)) {
              found = true;
              if (sub.unavailableReason) reasons.add(sub.unavailableReason);
            }
          }
        }
        const status: TicketLineupStatus = reasons.has("banco")
          ? "banco"
          : reasons.has("lesionado") ||
              reasons.has("suspenso") ||
              reasons.has("indisponivel") ||
              !found
            ? "fora"
            : reasons.has("duvida")
              ? "duvida"
              : "titular";
        alerts.push({
          pick,
          status,
          matchId: match.id,
          league: match.league,
          date: match.date,
          kickoff: match.kickoff,
          homeTeam: match.homeTeam,
          awayTeam: match.awayTeam,
          lineupCheckedAt: match.lineupCheckedAt.toISOString(),
        });
      }
      return { scope, alerts };
    },
});

export const markTicketLineupAlertsNotified = defineAction({
    description:
      "Marks ticket legs' automatic lineup alert as sent (after the chat message went out), recording the status that was told (titular/banco/fora/duvida), so listTicketLineupAlerts never returns them again. Scope defaults to 'principal'; other scopes are isolated test namespaces.",
    request: z.object({
      scope: ticketScope,
      items: z
        .array(
          z.object({
            pickId: z.string().min(1).max(300),
            status: ticketLineupStatus,
          }),
        )
        .min(1)
        .max(100),
    }),
    response: z.object({ ok: z.literal(true), marked: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; marked: number }> {
      const scope = args.scope ?? "principal";
      const db = ctx.db<typeof schema>();
      let marked = 0;
      for (const item of args.items) {
        const updated = await db
          .update(schema.ticketPicks)
          .set({
            lineupNotifiedAt: new Date(),
            lineupNotifiedStatus: item.status,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.ticketPicks.scope, scope),
              eq(schema.ticketPicks.pickId, item.pickId),
            ),
          )
          .returning({ id: schema.ticketPicks.id });
        marked += updated.length;
      }
      return { ok: true, marked };
    },
});

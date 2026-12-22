// Salvar jogos da NBA: upsert único e o pull completo da janela.

import { z, type Ctx } from "@hatch/space-sdk";
import { eq, gte, inArray, lt } from "drizzle-orm";
import {
  addDaysIso,
  fetchNbaCollidingShortNames,
  fetchNbaFixtures,
  fetchNbaTeam,
  mapPool,
  type NbaTeamCollected,
} from "./espn";
import { matchKeyOf } from "../coleta-futebol/salvar-jogos";
import { nbaTeam, type NbaMatchInput } from "../guardas/schemas";
import {
  guardNbaPlayers,
  type GuardOptions,
  type RejectedEntry,
} from "../guardas/trava-nomes";
import * as schema from "../schema";
import { nowInSaoPaulo } from "../shared";

// Upsert único de jogo NBA (deduplicação clean code,
// 2026-12-21): o pull da ESPN e a ação saveNbaMatchData gravavam
// o mesmo payload com o mesmo upsert, cada um do seu jeito. A
// diferença entre os caminhos continua explícita nos parâmetros:
// o pull valida por construção e descarta os rejeitados em
// silêncio (rejected/opts ausentes); a ação exige elenco
// (requireRoster) e devolve os rejeitados na resposta.
export async function upsertNbaMatch(
  ctx: Ctx,
  match: NbaMatchInput,
  rejected: RejectedEntry[] = [],
  opts?: GuardOptions,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const key = matchKeyOf(match);
  // Duplicate guard (name guard, 2026-12-18): same name twice or
  // identical sequences under two names in one team never saves.
  const payload = JSON.stringify({
    home: {
      ...match.home,
      players: guardNbaPlayers(
        match.home.players,
        match.homeTeam,
        match.homeRoster,
        rejected,
        opts,
      ),
    },
    away: {
      ...match.away,
      players: guardNbaPlayers(
        match.away.players,
        match.awayTeam,
        match.awayRoster,
        rejected,
        opts,
      ),
    },
  });
  const existing = await db
    .select({ id: schema.nbaMatches.id })
    .from(schema.nbaMatches)
    .where(eq(schema.nbaMatches.matchKey, key));
  if (existing[0]) {
    await db
      .update(schema.nbaMatches)
      .set({
        date: match.date,
        kickoff: match.kickoff,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam,
        note: match.note ?? null,
        sourceUrl: match.sourceUrl ?? null,
        payload,
        updatedAt: new Date(),
      })
      .where(eq(schema.nbaMatches.id, existing[0].id));
  } else {
    await db.insert(schema.nbaMatches).values({
      matchKey: key,
      date: match.date,
      kickoff: match.kickoff,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      note: match.note ?? null,
      sourceUrl: match.sourceUrl ?? null,
      payload,
      updatedAt: new Date(),
    });
  }
}

export async function pullNbaMatches(
  ctx: Ctx,
  days: number,
): Promise<{ saved: number; games: number }> {
  const db = ctx.db<typeof schema>();
  const today = nowInSaoPaulo().date;
  const endDate = addDaysIso(today, days - 1);
  await db.delete(schema.nbaMatches).where(lt(schema.nbaMatches.date, today));
  const fixtures = await fetchNbaFixtures(today, days);
  // A game that left the schedule (postponed) leaves the list too.
  const fixtureKeys = new Set(fixtures.map((f) => matchKeyOf(f)));
  const stored = await db
    .select({
      id: schema.nbaMatches.id,
      matchKey: schema.nbaMatches.matchKey,
      date: schema.nbaMatches.date,
    })
    .from(schema.nbaMatches)
    .where(gte(schema.nbaMatches.date, today));
  // Only rows inside this pull's window are pruned; a partial pull
  // (fewer days) never touches games beyond it.
  const pruneIds = stored
    .filter((row) => row.date <= endDate && !fixtureKeys.has(row.matchKey))
    .map((row) => row.id);
  if (pruneIds.length > 0) {
    await db
      .delete(schema.nbaMatches)
      .where(inArray(schema.nbaMatches.id, pruneIds));
  }

  const collidingShortNames = await fetchNbaCollidingShortNames([
    ...new Set(fixtures.flatMap((f) => [f.homeTeamId, f.awayTeamId])),
  ]);
  const teamCache = new Map<string, Promise<NbaTeamCollected>>();
  const teamOf = (teamId: string) => {
    let pending = teamCache.get(teamId);
    if (!pending) {
      pending = fetchNbaTeam(teamId);
      teamCache.set(teamId, pending);
    }
    return pending;
  };

  let saved = 0;
  const dates = [...new Set(fixtures.map((f) => f.date))].sort();
  for (const date of dates) {
    const dayFixtures = fixtures.filter((f) => f.date === date);
    const teamIds = [
      ...new Set(dayFixtures.flatMap((f) => [f.homeTeamId, f.awayTeamId])),
    ];
    // Teams of the day in parallel; a team whose fetch fails skips
    // only its own games this run, never the whole day.
    const teams = new Map<string, NbaTeamCollected>();
    await mapPool(teamIds, 4, async (teamId) => {
      try {
        teams.set(teamId, await teamOf(teamId));
      } catch {
        teamCache.delete(teamId);
      }
    });
    // Expand a colliding short name to the athlete's full roster
    // name and drop any duplicated athlete record before saving.
    const expandTeam = (
      team: NbaTeamCollected,
    ): z.infer<typeof nbaTeam> => {
      const seenAthletes = new Set<string>();
      return {
        pointsPerGame: team.pointsPerGame,
        players: team.players
          .filter((player) => {
            if (seenAthletes.has(player.athleteId)) return false;
            seenAthletes.add(player.athleteId);
            return true;
          })
          .map((player) => {
            const { fullName, athleteId: _athleteId, ...rest } = player;
            return {
              ...rest,
              name: collidingShortNames.has(rest.name)
                ? fullName
                : rest.name,
            };
          }),
      };
    };
    for (const fixture of dayFixtures) {
      const home = teams.get(fixture.homeTeamId);
      const away = teams.get(fixture.awayTeamId);
      if (!home || !away) continue;
      await upsertNbaMatch(ctx, {
        date: fixture.date,
        kickoff: fixture.kickoff,
        homeTeam: fixture.homeTeam,
        awayTeam: fixture.awayTeam,
        note: null,
        sourceUrl: fixture.sourceUrl,
        home: expandTeam(home),
        away: expandTeam(away),
      });
      saved += 1;
    }
    ctx.invalidateQueries();
  }
  return { saved, games: fixtures.length };
}

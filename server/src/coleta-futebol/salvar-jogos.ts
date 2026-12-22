// Salvar jogos de futebol: upsert, poda de jogos passados e a
// limpeza dos dados só do dia do jogo em partidas futuras.

import { type Ctx } from "@hatch/space-sdk";
import { eq, inArray, lt } from "drizzle-orm";
import {
  isCupLeague,
  isEflCupLeague,
  isGreekLeague,
  isRemovedLeague,
  isShotsOnTargetLeague,
  isShotsOnlyLeague,
  REMOVED_LEAGUES,
} from "./ligas";
import { normalizeTeamLines } from "../guardas/posicoes";
import { type MatchInput } from "../guardas/schemas";
import {
  guardTeamLines,
  nameTokens,
  type GuardOptions,
  type RejectedEntry,
} from "../guardas/trava-nomes";
import * as schema from "../schema";
import { kickoffMinutesOf, nowInSaoPaulo } from "../shared";

export function matchKeyOf(m: { date: string; homeTeam: string; awayTeam: string }): string {
  return `${m.date}|${m.homeTeam}|${m.awayTeam}`;
}

// Minutes from `now` (America/Sao_Paulo) until a match on `date` kicking
// off at `kickoff`; negative once it has started, null when the date or
// kickoff cannot be parsed.
export function minutesUntilKickoff(
  date: string,
  kickoff: string,
  now: { date: string; minutes: number },
): number | null {
  const km = kickoffMinutesOf(kickoff);
  if (km === null) return null;
  const dayMs = 24 * 60 * 60 * 1000;
  const dayDiff = Math.round(
    (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${now.date}T00:00:00Z`).getTime()) / dayMs,
  );
  if (!Number.isFinite(dayDiff)) return null;
  return dayDiff * 24 * 60 + km - now.minutes;
}

export function isUpcoming(
  date: string,
  kickoff: string,
  now: { date: string; minutes: number },
): boolean {
  if (date > now.date) return true;
  if (date < now.date) return false;
  const km = kickoffMinutesOf(kickoff);
  if (km === null) return true;
  return km > now.minutes;
}

// A match only leaves the list when the day rolls over (user request,
// 2026-12-13: "você só vai tirar o jogo da lista quando virar o dia ou
// seja, se tiver jogos hoje, eles só vão sumir amanhã às 00h"): today's
// matches stay listed all day, even after kickoff and after they end,
// and are deleted only once their date is before today in
// America/Sao_Paulo — i.e. from 00h of the next day on. This supersedes
// the 2026-12-10 kickoff-time pruning. The same pass deletes every
// stored match of a removed championship (REMOVED_LEAGUES — Copa del
// Rey since 2026-12-15, no market there): the first list or refresh
// after the removal wipes its saved matches, and the save guards
// keep it from ever coming back.
export async function pruneStoredMatches(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const now = nowInSaoPaulo();
  await db.delete(schema.matches).where(lt(schema.matches.date, now.date));
  await db
    .delete(schema.matches)
    .where(inArray(schema.matches.league, [...REMOVED_LEAGUES]));
}

// Replacement data is match-day-only (user request, 2026-12-10): when a
// general pull saves a match that is NOT played today (America/Sao_Paulo),
// drop every unavailable-starter line (it exists only because of the
// embedded `substitute`). Situação is the exception (user request, 2026-12-12):
// a player in dúvida is a candidate in any match, future ones included,
// so his own line survives with `unavailableReason: "duvida"` (only the
// embedded substitute is dropped) and the page shows him marked and
// seal-less; a lesionado/suspenso line without a substitute vehicle is
// dropped too, so he can never reappear as a candidate. The "banco"
// mark (2026-12-13) is match-day-only like the substitute vehicle —
// the official XI does not exist for a future match — so on a match
// not played today the mark and its embedded substitute (who entered
// in his place, 2026-12-13) are cleared and the player himself stays.
// The ~1h
// pre-match lineup check saves through a different path and is
// unaffected: it only ever runs on match day.
function stripReplacementLines(
  lines: MatchInput["home"]["shots"],
): MatchInput["home"]["shots"] {
  return lines
    .filter(
      (p) =>
        p.unavailableReason !== "lesionado" &&
        p.unavailableReason !== "suspenso" &&
        (!p.substitute ||
          p.unavailableReason === "duvida" ||
          p.unavailableReason === "banco"),
    )
    .map((p) =>
      p.substitute || p.unavailableReason === "banco"
        ? {
            ...p,
            substitute: null,
            unavailableReason:
              p.unavailableReason === "banco" ? null : p.unavailableReason,
          }
        : p,
    );
}

export function stripFutureReplacements(m: MatchInput, today: string): MatchInput {
  if (m.date === today) return m;
  const clean = stripReplacementLines;
  const cleanTeam = (t: MatchInput["home"]): MatchInput["home"] => ({
    shots: clean(t.shots),
    shotsOnTarget: clean(t.shotsOnTarget ?? []),
    shotsOutsideBox: clean(t.shotsOutsideBox),
    tackles: clean(t.tackles),
    foulsCommitted: clean(t.foulsCommitted),
    foulsSuffered: clean(t.foulsSuffered),
    dispossessed: clean(t.dispossessed ?? []),
    context: t.context ?? null,
    // The probable formation is not match-day-only data (unlike the
    // substitute vehicle): it survives the future-match strip.
    formation: t.formation ?? null,
  });
  return { ...m, home: cleanTeam(m.home), away: cleanTeam(m.away) };
}

export async function upsertMatches(
  ctx: Ctx,
  list: MatchInput[],
  opts?: {
    todayOnlyReplacements?: boolean;
    // "required": collection save, full current roster or the
    // team's lines are rejected. "new-names": lineup check —
    // names already stored pass, new names need the roster.
    // Absent: internal seed only, duplicate guard alone.
    rosterMode?: "required" | "new-names";
  },
): Promise<{ saved: number; rejected: RejectedEntry[] }> {
  const db = ctx.db<typeof schema>();
  const today = nowInSaoPaulo().date;
  let saved = 0;
  const rejected: RejectedEntry[] = [];
  for (const raw of list) {
    // A removed championship (Copa del Rey, 2026-12-15) is never
    // saved again — not by a general pull, not by the lineup check,
    // not by a task still in flight from before the removal.
    if (isRemovedLeague(raw.league)) continue;
    // Collection save without a full current roster for either
    // team: the match is not saved at all (and a stored version is
    // left exactly as it is) — unvalidated names never enter, and
    // rejecting line by line would wipe the stored lists.
    if (
      opts?.rosterMode === "required" &&
      ((raw.homeRoster?.length ?? 0) < 18 ||
        (raw.awayRoster?.length ?? 0) < 18)
    ) {
      for (const [team, roster] of [
        [raw.homeTeam, raw.homeRoster],
        [raw.awayTeam, raw.awayRoster],
      ] as const) {
        if ((roster?.length ?? 0) < 18) {
          rejected.push({
            team,
            market: "elenco",
            name: "",
            reason:
              "elenco atual do time não enviado ou incompleto: jogo não salvo, nomes não validados não entram",
          });
        }
      }
      continue;
    }
    const stripped = opts?.todayOnlyReplacements ? stripFutureReplacements(raw, today) : raw;
    // The dominance context survives a re-save that does not carry it
    // (e.g. the ~1h lineup check, which only corrects players): any
    // context field the incoming match leaves null is filled from the
    // stored payload instead of being wiped.
    const existingRows = await db
      .select({ payload: schema.matches.payload })
      .from(schema.matches)
      .where(eq(schema.matches.matchKey, matchKeyOf(stripped)));
    const existing = existingRows[0]
      ? (JSON.parse(existingRows[0].payload) as {
          home: MatchInput["home"];
          away: MatchInput["away"];
          referee?: MatchInput["referee"];
        })
      : null;
    // In a cup match the context sample changed source (2026-12-13
    // adaptation: the team's main league, not 1–3 cup games), so an
    // incoming cup context REPLACES the stored one field for field —
    // a null never resurrects a stored cup-sample number (shotsFor
    // 27 from two cup games). Other leagues keep the merge below.
    const cupMatch = isCupLeague(stripped.league);
    // Shots-only leagues (Süper Lig, Coppa Italia,
    // Europa League): the hidden stats are no longer collected, so a
    // re-save arrives with those lists empty (or, in the lineup
    // check, copied as stored). Stored hidden data is never deleted
    // by that: a non-empty stored list wins over whatever the save
    // carries, and only a match with nothing stored yet keeps the
    // incoming lists (e.g. a pull already in flight when the rule
    // landed — its data stays, hidden). Since the 2026-12-13
    // correction, shots from outside the box are hidden data in
    // Süper Lig and Coppa Italia too (Chutes a gol took
    // their place), and shots on target are hidden data everywhere
    // else. Since 2026-12-15 the same holds for the EFL Cup's
    // tackles, shots from outside the box and dispossessed (its
    // fouls lists are displayed and overwrite normally). A save that
    // does not carry shotsOnTarget at all (a pull started before the
    // field existed) never wipes a stored list, in any league.
    // Since 2026-12-18 the same holds for the Super League Grécia's
    // outside-box, tackles, fouls and dispossessed lists (no
    // outside-box/tackles/fouls market there — GREEK_RULE_PT
    // above); its shots list is displayed and overwrites normally.
    const shotsOnly = isShotsOnlyLeague(stripped.league);
    const shotsOnTargetLeague = isShotsOnTargetLeague(stripped.league);
    const eflCup = isEflCupLeague(stripped.league);
    const greek = isGreekLeague(stripped.league);
    const mergeStored = (
      incoming: MatchInput["home"],
      stored: MatchInput["home"] | undefined,
    ): MatchInput["home"] => ({
      ...incoming,
      ...(shotsOnly && stored
        ? {
            ...(shotsOnTargetLeague && stored.shotsOutsideBox.length > 0
              ? { shotsOutsideBox: stored.shotsOutsideBox }
              : {}),
            tackles: stored.tackles.length > 0 ? stored.tackles : incoming.tackles,
            foulsCommitted:
              stored.foulsCommitted.length > 0
                ? stored.foulsCommitted
                : incoming.foulsCommitted,
            foulsSuffered:
              stored.foulsSuffered.length > 0
                ? stored.foulsSuffered
                : incoming.foulsSuffered,
            dispossessed:
              (stored.dispossessed?.length ?? 0) > 0
                ? stored.dispossessed
                : incoming.dispossessed,
          }
        : {}),
      // EFL Cup hidden lists (tackles, outside-box shots,
      // dispossessed — no market since 2026-12-15): same preservation
      // as the shots-only leagues above.
      ...(eflCup && stored
        ? {
            shotsOutsideBox:
              stored.shotsOutsideBox.length > 0
                ? stored.shotsOutsideBox
                : incoming.shotsOutsideBox,
            tackles: stored.tackles.length > 0 ? stored.tackles : incoming.tackles,
            dispossessed:
              (stored.dispossessed?.length ?? 0) > 0
                ? stored.dispossessed
                : incoming.dispossessed,
          }
        : {}),
      // Greek hidden lists (outside-box shots, tackles, fouls
      // committed/suffered and dispossessed — no market since
      // 2026-12-18): same preservation as above.
      ...(greek && stored
        ? {
            shotsOutsideBox:
              stored.shotsOutsideBox.length > 0
                ? stored.shotsOutsideBox
                : incoming.shotsOutsideBox,
            tackles: stored.tackles.length > 0 ? stored.tackles : incoming.tackles,
            foulsCommitted:
              stored.foulsCommitted.length > 0
                ? stored.foulsCommitted
                : incoming.foulsCommitted,
            foulsSuffered:
              stored.foulsSuffered.length > 0
                ? stored.foulsSuffered
                : incoming.foulsSuffered,
            dispossessed:
              (stored.dispossessed?.length ?? 0) > 0
                ? stored.dispossessed
                : incoming.dispossessed,
          }
        : {}),
      // Shots on target preserved when hidden (every league but the
      // two) or when the save predates the field (absent, not an
      // explicit empty list from a current pull).
      ...((stored?.shotsOnTarget?.length ?? 0) > 0 &&
      (!shotsOnTargetLeague || incoming.shotsOnTarget === undefined)
        ? { shotsOnTarget: stored?.shotsOnTarget }
        : {}),
      // The formation survives a re-save that does not carry it,
      // like the context: an incoming confirmed formation (official
      // XI) replaces the stored probable one, but a null incoming
      // formation never wipes a stored one.
      formation: incoming.formation ?? stored?.formation ?? null,
      context: cupMatch
        ? {
            possessionPct: incoming.context?.possessionPct ?? null,
            shotsForPerGame: incoming.context?.shotsForPerGame ?? null,
            shotsAgainstPerGame: incoming.context?.shotsAgainstPerGame ?? null,
            foulsCommittedPerGame: incoming.context?.foulsCommittedPerGame ?? null,
            foulsSufferedPerGame: incoming.context?.foulsSufferedPerGame ?? null,
          }
        : {
            possessionPct:
              incoming.context?.possessionPct ?? stored?.context?.possessionPct ?? null,
            shotsForPerGame:
              incoming.context?.shotsForPerGame ?? stored?.context?.shotsForPerGame ?? null,
            shotsAgainstPerGame:
              incoming.context?.shotsAgainstPerGame ??
              stored?.context?.shotsAgainstPerGame ??
              null,
            // Greek team foul averages are hidden data since
            // 2026-12-18 (no fouls market, rows not shown, no
            // longer collected): a stored number is preserved
            // exactly as saved and an incoming one never replaces
            // it; with nothing stored they stay null.
            foulsCommittedPerGame: greek
              ? (stored?.context?.foulsCommittedPerGame ?? null)
              : (incoming.context?.foulsCommittedPerGame ??
                stored?.context?.foulsCommittedPerGame ??
                null),
            foulsSufferedPerGame: greek
              ? (stored?.context?.foulsSufferedPerGame ?? null)
              : (incoming.context?.foulsSufferedPerGame ??
                stored?.context?.foulsSufferedPerGame ??
                null),
          },
    });
    const m: MatchInput = existing
      ? {
          ...stripped,
          home: mergeStored(stripped.home, existing.home),
          away: mergeStored(stripped.away, existing.away),
          // The referee survives a re-save that does not carry him
          // (e.g. the lineup check), like the context above.
          referee: stripped.referee ?? existing.referee ?? null,
        }
      : stripped;
    // Name guard (2026-12-18): validate every name in the final
    // lists — incoming and stored-hidden alike — against the
    // current roster the task sent; hybrids, off-roster names and
    // duplicate identical sequences are rejected and reported,
    // never stored. The roster itself is not persisted.
    const knownNamesOf = (
      team: MatchInput["home"] | undefined,
    ): Set<string> => {
      const names = new Set<string>();
      if (!team) return names;
      for (const lines of [
        team.shots,
        team.shotsOnTarget ?? [],
        team.shotsOutsideBox,
        team.tackles,
        team.foulsCommitted,
        team.foulsSuffered,
        team.dispossessed ?? [],
      ]) {
        for (const line of lines) {
          names.add(nameTokens(line.name).join(" "));
          if (line.substitute) {
            names.add(nameTokens(line.substitute.name).join(" "));
          }
        }
      }
      return names;
    };
    const guardOpts = (
      side: "home" | "away",
    ): GuardOptions | undefined =>
      opts?.rosterMode === "required"
        ? { requireRoster: true }
        : opts?.rosterMode === "new-names"
          ? {
              requireRoster: true,
              knownNames: knownNamesOf(existing?.[side]),
            }
          : undefined;
    const payload = JSON.stringify({
      home: normalizeTeamLines(
        guardTeamLines(m.home, m.homeTeam, raw.homeRoster, rejected, guardOpts("home")),
      ),
      away: normalizeTeamLines(
        guardTeamLines(m.away, m.awayTeam, raw.awayRoster, rejected, guardOpts("away")),
      ),
      referee: m.referee ?? null,
    });
    await db
      .insert(schema.matches)
      .values({
        matchKey: matchKeyOf(m),
        league: m.league,
        date: m.date,
        kickoff: m.kickoff,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        note: m.note ?? null,
        sourceUrl: m.sourceUrl ?? null,
        payload,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schema.matches.matchKey,
        set: {
          league: m.league,
          kickoff: m.kickoff,
          note: m.note ?? null,
          sourceUrl: m.sourceUrl ?? null,
          payload,
          updatedAt: new Date(),
        },
      });
    saved += 1;
  }
  return { saved, rejected };
}

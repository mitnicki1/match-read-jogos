// Campeonatos cobertos pela coleta de futebol e as chaves de
// refresh de cada pull.

import {
  CUP_SAMPLE_LEAGUES,
  EFL_CUP_LEAGUE_NAMES,
  GREEK_LEAGUE_NAMES,
  SHOTS_ONLY_LEAGUE_NAMES,
  SHOTS_ON_TARGET_LEAGUE_NAMES,
  nameKey,
} from "../shared";

export const REFRESH_KEY = "matches";

// The leagues the automatic pull covers. `refreshMatches` can be scoped
// to exactly one of them (the `league` argument): a league-scoped pull
// gets a dedicated task with the whole budget for that league alone.
// This exists because the general pull starved the Bundesliga
// (diagnosed 2026-12-11): one task covering all 8 leagues, capped at
// 20 matches and ordered favorites-first, spent every run re-pulling
// LaLiga / Serie A / Premier League and ended before reaching a single
// Bundesliga fixture — two full refreshes saved 32 matches, all from
// those three leagues, and zero Bundesliga matches even though
// matchday 13 (11–13 Dec 2026) was inside the window. Even the
// league-scoped task then failed (diagnosed 2026-12-11): it still had
// to discover the league's fixture list cold and assemble ~10 matches,
// so the 5-minute window expired before the FIRST match was finished
// and nothing was saved. The per-match mode (`league` + `match`)
// splits a league pull into one task per match — each task gets the
// match's pre-resolved StatsHub fixture URL in its message, opens that
// page directly, assembles only that match and saves it immediately,
// so every match has its own 5-minute window.

// MLS joined as the 9th covered league (user request, 2026-12-13:
// "Adicione uma nova liga, MLS e já com as regras que fizemos") — a
// normal league like the others, NOT under the Europa League
// stat-hiding rule: all five stats, up to 8 approved candidates
// per team in every market (shot markets since 2026-12-18), averages and
// sequences counting only MLS games he started, most recent first,
// situação/substitute/Banco marks, team context, referee, Confronto
// direto, Regular seal and yellow highlight under the current rules.
// Stored and displayed under the name "MLS".
// Liga MX joined as the 10th covered league (user request, 2026-12-13:
// "Já puxa então os jogos do campeonato mexicano", right after learning
// the MLS season ends with its 18/12 final) — a normal league like the
// others, NOT under the Europa League stat-hiding rule: all five stats,
// up to 8 approved candidates per team in every market (shot
// markets since 2026-12-18), averages and sequences counting only Liga MX games he
// started, most recent first, situação/substitute/Banco marks, team
// context, referee, Confronto direto, Regular seal and yellow highlight
// under the current rules. Stored and displayed under the name "Liga MX".
// Five more competitions remain from those added on 2026-12-13
// (user request to pull each championship in its own call): Süper
// Lig (Turquia), Super League Grécia, Saudi Pro League, Coppa
// Italia and EFL Cup. Copa del Rey joined then too, but was
// removed on 2026-12-15 (user order: no market for that
// championship) — see REMOVED_LEAGUES below. Each is a normal covered
// competition like MLS/Liga MX: up to 8 approved per team in
// every displayed market (shot markets since 2026-12-18),
// averages and sequences counting only that competition's games he
// started — EXCEPT the two cups (Coppa Italia and EFL Cup),
// whose sample comes from each team's main league since
// 2026-12-13 (see CUP_RULE_PT below: the cup-only sample emptied
// every list) — most recent first, situação/substitute/Banco marks,
// team context, referee, Regular seal and yellow highlight under the
// current rules. Since the user order of 2026-12-13, two of the
// five are shots-only like Europa League — Süper Lig and Coppa
// Italia have no tackles/fouls market and no shots-from-
// outside-the-box market either, so only Chutes and Chutes a gol are
// shown/pulled there and no dispossessed / Confronto direto is
// collected (see SHOTS_ONLY_RULE_PT below); EFL Cup, since the user
// order of 2026-12-15, shows/pulls only Chutes, Faltas cometidas and
// Faltas sofridas — no tackles or shots-from-outside-the-box market,
// no dispossessed / Confronto direto (see EFL_CUP_RULE_PT below);
// Super League Grécia, since the user orders of 2026-12-18, shows/
// pulls only Chutes — no fouls committed/suffered, tackles or
// shots-from-outside-the-box market there, no dispossessed /
// Confronto direto (see GREEK_RULE_PT below);
// Saudi Pro League keeps all five stats, up to 8 approved
// candidates in tackles/fouls and the Confronto direto. Each one is pulled in its OWN league-scoped
// call/task, exactly like MLS and Liga MX were — `refreshAddedCompetitions`
// below fires the five separate league pulls, one task per competition,
// each saving through saveMatchData with its own `onlyLeague` guard.
export const ADDED_LEAGUES = [
  "Süper Lig",
  "Super League Grécia",
  "Saudi Pro League",
  "Coppa Italia",
  "EFL Cup",
] as const;

// Cup adaptation (user approval, 2026-12-13: "Pode então fazer uma
// adaptação pra esses campeonatos", after finding Coppa Italia's
// and EFL Cup's saved matches with all five stats empty): in a cup
// a team has played only 1–3 matches, so the competition-only
// sample plus the at-least-7-starts zeros rule eliminated every
// player and the lists saved empty. In these two cups ONLY, the sample (player averages/sequences and team context;
// neither cup collects dispossessed anymore — Coppa Italia is
// shots-only and EFL Cup lost the tackles market on 2026-12-15)
// comes from each team's main league instead —
// Serie A for Coppa Italia and Premier League
// for EFL Cup; a lower-division team uses its own league. The match
// stays a cup match (league, date, kickoff, teams, situação,
// probable/official lineup, formation/role and referee are the
// cup game's); only the sample's source changes. Starter-only, last
// 10 starts most-recent-first, top 5 in the shot markets,
// situação/substitute/Banco, formation/role, context, referee,
// Regular seal and yellow highlight all keep their current rules;
// the top-8 pool remains in the EFL Cup's fouls markets (its tackles
// and outside-box markets were removed on 2026-12-15, Confronto
// direto included — see EFL_CUP_RULE_PT below), and Coppa Italia is
// shots-only since 2026-12-13 (see SHOTS_ONLY_RULE_PT below). Every other competition — Champions and
// Europa League included — stays competition-only, unchanged. A
// team with no data in its league stays empty; nothing is invented
// or padded from another competition. `refreshCupMatches` re-pulls
// the already-saved cup matches one agent/task per match, in
// parallel (user order, 2026-12-13), never two agents on the same
// match.
type CupLeague = keyof typeof CUP_SAMPLE_LEAGUES;

export function isCupLeague(league: string): league is CupLeague {
  return league in CUP_SAMPLE_LEAGUES;
}

// Shots-only leagues (user orders, 2026-12-13: Süper Lig and
// Coppa Italia have no market for fouls suffered, fouls
// committed or tackles — shots only — then the correction
// "Chutes pra fora também.
// Inclua chutes a gol" — the same treatment Europa League has had
// since 2026-12-10, with shots on target in place of shots from
// outside the box): in Süper Lig and Coppa Italia the
// match page shows only Chutes and Chutes a gol; in Europa League,
// only Chutes and Chutes de fora da área (client-side `visibleStats`
// in App.tsx). Everything else is hidden there, and future
// collections no longer pull it — nor the dispossessed list /
// Confronto direto, which only feeds Desarmes. Shots on target
// (`shotsOnTarget`) follow the same rules as every other stat:
// starter-only, last 10 starts most-recent-first, up to 8
// approved per team (2026-12-18), situação/substitute/Banco,
// formation/role, team context, referee, Regular seal and
// yellow highlight with the shots-on-target function x market
// bands (atacante/ponta/meia ofensivo normal; lateral/ala
// moderado; volante fora salvo prova excepcional; zagueiro fora
// de vez in every shot market since 2026-12-18). In
// Coppa Italia the sample still comes from each team's main
// league (cup adaptation above); in Süper Lig, from the Süper
// Lig itself. Stored hidden data in these leagues is NOT deleted:
// it stays in the payload, hidden, and `upsertMatches` preserves it
// across re-saves that arrive with those lists empty. EFL Cup has
// its own rule since 2026-12-15 (no tackles / outside-box market —
// see EFL_CUP_RULE_PT below); every other competition keeps all
// five stats, up to 8 approved in tackles/fouls and the Confronto
// direto, unchanged, and never collects shots on target. No new interface text beyond the stat
// name "Chutes a gol". `refreshShotsOnTargetMatches` re-pulls the
// already-saved Süper Lig and Coppa Italia matches
// still missing shots on target, one task/agent per match, all in
// parallel, never two agents on the same match, merging only the
// shotsOnTarget lists so nothing else stored is touched.
const SHOTS_ONLY_LEAGUES = SHOTS_ONLY_LEAGUE_NAMES;

export function isShotsOnlyLeague(league: string): boolean {
  return (SHOTS_ONLY_LEAGUES as readonly string[]).includes(league);
}

// The two leagues where Chutes a gol replaces Chutes de fora da
// área (user correction, 2026-12-13). Europa League is shots-only
// too but keeps shots from outside the box and never shows shots
// on target.
const SHOTS_ON_TARGET_LEAGUES = SHOTS_ON_TARGET_LEAGUE_NAMES;

export function isShotsOnTargetLeague(league: string): boolean {
  return (SHOTS_ON_TARGET_LEAGUES as readonly string[]).includes(league);
}

// EFL Cup without tackles / outside-box shots (user order,
// 2026-12-15: "Na efl Cup pode tirar o mercado de desarmes e chutes
// de fora da área"): the match page shows only Chutes, Faltas
// cometidas and Faltas sofridas (client-side `visibleStats` in
// App.tsx), future collections no longer pull tackles, shots from
// outside the box or the dispossessed list, and the Confronto
// direto — which lives inside Desarmes — does not apply there. The
// sample still comes from each team's main league (cup adaptation
// above), starter-only as always; every displayed market keeps
// the top-8 approved pool (shots included since 2026-12-18). Stored tackles/outside-box/dispossessed
// data is NOT deleted: it stays in the payload, hidden, and
// `upsertMatches` preserves it across re-saves that arrive with
// those lists empty.
const EFL_CUP_LEAGUES = EFL_CUP_LEAGUE_NAMES;

export function isEflCupLeague(league: string): boolean {
  return (EFL_CUP_LEAGUES as readonly string[]).includes(league);
}

// Super League Grécia without the fouls, tackles and
// outside-box markets (user orders, 2026-12-18: "Mercado de
// faltas sofridas e cometidas não tem para o campeonato grego,
// ou seja, pode tirar", then "tirar desarmes também", then "Pode
// tirar chutes de fora do grego"): the match page shows only
// Chutes (client-side `visibleStats` in algorithms/football.ts,
// aliases included), the Melhores tab and the "+ Bilhete"
// selection follow the same visible markets, and future
// collections no longer pull fouls committed, fouls suffered,
// tackles or shots from outside the box there — nor the
// dispossessed list, since the Confronto direto lives inside
// Desarmes and does not apply
// there.
// The teams' fouls-per-game context numbers also stop there:
// with no fouls market they have no function in that
// championship, so the Domínio block does not show those rows
// for a Greek match and collections save them as null
// Stored hidden data — outside-box,
// tackles, fouls and dispossessed player lists and team foul
// context alike — is NOT deleted: it stays in the payload,
// hidden, and
// `upsertMatches`/`mergeTeamContext` preserve it across re-saves.
const GREEK_LEAGUES = GREEK_LEAGUE_NAMES;

export function isGreekLeague(league: string): boolean {
  return (GREEK_LEAGUES as readonly string[]).includes(league);
}

export const COVERED_LEAGUES = [
  "Champions League",
  "Europa League",
  "LaLiga",
  "Premier League",
  "Serie A",
  "Bundesliga",
  "Brasileirão",
  "Libertadores",
  "MLS",
  "Liga MX",
  ...ADDED_LEAGUES,
] as const;

export type CoveredLeague = (typeof COVERED_LEAGUES)[number];

// Championships the user removed from the site (2026-12-15: "Pode
// apagar a copa del Rey, não tem mercado pra esse campeonato").
// Copa del Rey is no longer a covered league — no pull collects it
// (it is absent from COVERED_LEAGUES, ADDED_LEAGUES, the cup
// adaptation and the shots-only lists above) — its stored matches
// are deleted by migration 0004 and by pruneStoredMatches, and
// every save path discards it (upsertMatches and the merge
// backfills), so a collection task
// still in flight from before the removal cannot bring it back.
export const REMOVED_LEAGUES = ["Copa del Rey", "Copa do Rei"] as const;

export function isRemovedLeague(league: string): boolean {
  const name = nameKey(league);
  return REMOVED_LEAGUES.some((removed) => removed.toLowerCase() === name);
}

// Each added competition's own refresh-status key, so its separate pull
// is tracked apart from the general "matches" pull (and from the other
// four): saveMatchData settles this key when a save arrives with that
// league as `onlyLeague`.
export function leagueRefreshKey(league: string): string {
  return `matches:${league}`;
}

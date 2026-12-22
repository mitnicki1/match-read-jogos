// Actions for the match-averages site.
//
// Data flow (the model the user chose): Muse pulls the numbers from
// StatsHub in the browser and the site reads the treated data stored here.
// Sources are split (user request, 2026-12-10): averages and last-10
// sequences come from StatsHub only, while the probable lineup, absences
// (injured/suspended) and likely replacements come from SofaScore, which
// is more reliable for lineups; when SofaScore is blocked (e.g. its
// Cloudflare check), the task falls back to another reliable lineup
// source — FotMob first, then UEFA.com / the clubs' official social media
// (user request, 2026-12-10). Unavailable-starter lines (with the
// embedded `substitute`) are a match-day-only feature (user request,
// 2026-12-10): the general pull only adds them for matches played TODAY
// (America/Sao_Paulo); future matches get their averages and top 5
// without any starter/substitute data, and `saveMatchData` strips
// starter lines from non-today matches so the rule holds even if a pull
// includes them by mistake.
// Shots-only leagues hide tackles, fouls committed and fouls suffered:
// Europa League (since 2026-12-10) shows shots and shots from outside
// the box; Süper Lig and Coppa Italia (user order of
// 2026-12-13, "não tem mercado pra faltas sofridas, cometidas e nem
// desarmes. Para esses campeonatos, considere apenas chutes", plus
// the correction the same day, "Chutes pra fora também. Inclua
// chutes a gol") show shots and shots ON TARGET — shots from outside
// the box have no market there either. Hidden stats are not rendered
// (client-side filter in App.tsx) and the refresh tasks no longer
// pull them — nor the dispossessed list — for those leagues, saving
// empty lists instead; stored hidden data is preserved, never
// deleted (see SHOTS_ONLY_RULE_PT below). EFL Cup (user order,
// 2026-12-15: "Na efl Cup pode tirar o mercado de desarmes e chutes
// de fora da área") hides tackles and shots from outside the box
// only — it shows/collects shots, fouls committed and fouls
// suffered, with no dispossessed / Confronto direto (see
// EFL_CUP_RULE_PT below); its stored tackles/outside-box/
// dispossessed data is likewise preserved, hidden. Super League
// Grécia (user orders, 2026-12-18: "Mercado de faltas sofridas e
// cometidas não tem para o campeonato grego, ou seja, pode tirar",
// then "tirar desarmes também", then "Pode tirar chutes de fora
// do grego") hides fouls committed, fouls suffered, tackles and
// shots from outside the box — it shows/pulls only shots, with no
// dispossessed / Confronto direto, and
// the teams' fouls-per-game context rows do not show or get
// collected there either (see GREEK_RULE_PT below); its stored
// outside-box/tackles/fouls/dispossessed data is likewise
// preserved, hidden. Every other league keeps all five stats,
// shots from outside the box included, and never collects shots
// on target.
// "Confronto direto" de desarmes (user request, 2026-12-12): inside the
// Desarmes view, each tackler is crossed position-against-position with
// the opponent he will face on the same side of the pitch (mirrored
// lanes: left back vs right winger, centre back vs centre forward,
// holding mid vs attacking mid…), shown in a block under the table
// comparing the target's
// dispossessed average with the tackler's own tackle average and
// showing an adjusted expectation (his average scaled by how much the
// target is dispossessed above the reference — the mean of both teams'
// top dispossessed lists in this match — capped at +30%; no league
// average is claimed). The ceding signal is ONLY the per-team
// `dispossessed` list (StatsHub "Dispossessed" + "Touches"): the user
// pointed out StatsHub publishes "desarmado", so fouls suffered are
// never a stand-in. Matches saved before that collection existed get
// the lists through `refreshDispossessed`, a targeted backfill that
// merges only the dispossessed lists into the stored payload and
// leaves every other number untouched; until then they show no block.
// "Domínio do confronto" (user request, 2026-12-12): each team also
// carries a `context` — its average possession (%), shots per game and
// shots conceded per game IN THE MATCH'S COMPETITION — from which the
// match page builds a dominance index (who tends to have the ball and
// play in the opponent's half) and a per-player context adjustment in
// every market: the dominated team's tackles and fouls committed rise
// in expectation, the dominant team's shots, shots from outside the
// box and fouls suffered rise, capped at ±30% so context pushes the
// expectation without inventing a new number. The context also carries
// each team's fouls committed and fouls suffered per game in the same
// competition (user request, 2026-12-12, after three reds fell because
// the opponent barely fouled — Elversberg and Betis committed 6 fouls
// in the match, Augsburg averaged 9.3 committed per game, the lowest
// in the Bundesliga): shown in the dominance block and crossed into
// the Regular seal's context filter, which bars a fouls-suffered seal
// when the opponent commits under 10 fouls per game and a
// fouls-committed seal when the player's own team does (exceptional
// 9-de-10 frequency releases, as with the other barriers). Stored
// matches without the context — or with the dominance numbers but
// still without the team foul averages — get it through
// `refreshTeamContext`, a targeted backfill (same shape as the
// dispossessed one) that merges only the two contexts, field by
// field, and leaves every player number untouched; until then the
// match page shows no dominance block and no adjustment chips, and
// the foul filter simply does not bar anyone.
// Só quem passa na regra de entrada + camada do árbitro (user
// decisions, 2026-12-12): the market lists show ONLY who passes the
// entry rule, three layers in order — situação first (lesionado/
// suspenso never appears in any market, only his probable substitute
// can; dúvida appears marked and never earns the seal — the lesson
// of the 5 voided bets that day: Mokwa, Bülter, Hendriks, Bolin and
// Kosugi never entered), the function x market matrix (normal/
// moderado/fora bands by Portuguese position; moderado needs
// 8-de-10 on the 0.5 line, fora 9-de-10, with sequence-mean floors
// in the shot markets — volante does not shoot, creative does not
// tackle, centre back and forward do not foul, unless the sequence
// itself proves the exception), and the zeros rule, unchanged (at
// least 7 games, at most 3 zeros in total, never 3 zeros in a row —
// "corta só com 3 zeros seguidos"). The full Regular profile
// (0.5/1.5/2.5 line cleared in 70%+ of the games, grounded mean) AND
// the context filter (dominance adjustment, team foul averages and
// the referee) earn the Regular SEAL on the row, not entry: stacking
// every seal criterion as the entry gate over the stored top-5 lists
// emptied 417 of 440 team/market screens (measured 2026-12-12, the
// user's "nenhum jogador está aparecendo"). Who does not pass the
// entry rule does not appear at all; the hidden unavailable starters
// are counted discreetly. Stored rows are never deleted by the rule:
// the client filters old top-5 lists on screen, and future pulls
// evaluate candidates beyond the top 5 by average, check every
// displayed candidate's situação (rechecked near kickoff, probable
// then official lineup — a stale situação is not enough) and save
// only who passes the whole entry rule (up to 8 approved
// candidates per market/team — tackles and both fouls markets
// since 2026-12-13, the João Mário case below; shot markets
// since 2026-12-18, the Kaiki case: the old top-5 shot quota
// cut a 1,29-mean full-back the book had mispriced, so Chutes,
// Chutes de fora da área and Chutes a gol collect up to 8 too,
// lateral/ala in Chutes passes at 70% on the 0.5 line with
// sequence mean at least 1.2, and zagueiro is out for good in
// every shot market, stored lines kept hidden). Hidden-profile
// method (user order, 2026-12-19, Nadir Zortea case; frequency
// tightened by his 2026-12-21 order "Coloca oito de dez" for
// matches from 2026-12-26 onward): lateral/ala in Chutes with
// sequence mean 0.90–1.30, the 0.5 line cleared in at least
// 8 de 10 (80%, proportional in a shorter sequence) in matches
// dated 2026-12-26 or later — 7 de 10 (70%) before that date,
// never retroactively — and at most 3 zeros also passes and is
// saved inside the same
// up-to-8 Chutes quota, even under the 1.2 mean floor — the
// profile the old cut hid; the earlier proof still stands above
// it, no other profile loosens, and lists/Melhores keep their
// existing display rules (ENTRY_RULE_PT below is the collection
// text; hasHiddenFullBackShotsProfile in football.ts is the
// screen-side gate).
// The collection flow
// per match is: get the match, find the appointed referee and his
// card averages (StatsHub referee page: yellows/reds/penalties per
// game — no fouls-per-game average exists there, cards are the
// strictness proxy; null when not appointed yet), then context and
// dispossessed, then evaluate candidates and save only the approved.
// In the fouls markets a lenient referee (under 3.0 yellows/game)
// bars unless 9-de-10 frequency, and a strict one (over 4.5)
// releases the dominance/team-fouls barriers at 8-de-10 or more.
// Matches saved without a referee gain one through `refreshReferee`
// -> `saveRefereeData`, which merges only the referee and never
// touches saved players. Minutes, odd comparison and calibration
// are later phases and are NOT collected or claimed yet.
// Averages and sequences are competition-only (user request, 2026-12-10):
// for each match, only the player's games in that match's own competition
// count — a Europa League match uses only his Europa League games, a
// Premier League match only his Premier League games. The sequence holds
// up to his 10 most recent games IN THAT COMPETITION and is simply
// shorter when he has played fewer than 10 there; it is never padded
// with games from other competitions.
// Starter-only from 2026-12-13 (user order: "não conta como reserva,
// apenas os jogos em que foi titular, e isso para todos os próximos
// jogadores que for incluído na lista"): every NEW collection of a
// player's average/sequence counts ONLY the games he STARTED in the
// match's competition — last 10 starts, most recent first, via the
// StatsHub "Escalação titular" / "Só titular" filter alongside the
// competition filter. Games coming on as a substitute never enter the
// sequence, the average or the zeros rule (which now needs at least 7
// starts). It applies to approved players, the probable substitute,
// the unavailable starter's vehicle line and the dispossessed list
// (touches average included) — i.e. `refreshMatches`,
// `refreshDispossessed`, and any player newly promoted/collected by
// `refreshLineups`. Matches already saved are NOT redone by this order
// (no post-submit refresh; the lineup check keeps saved numbers as
// they are), and nothing on screen changed — no new interface text.
// The case behind it: Eric Martel (Mainz) was cut in shots because his
// sequence counted 1–25-minute substitute appearances with 6 zeros
// (average 0.89); starts only, it is 3/0/4/2/0/2/2/2/1/2, average 1.8.
// If the starter filter does not exist for some stat on StatsHub, the
// task must not invent or mix substitute games in: it leaves that
// number unsaved and reports the missing filter in its final report.
// Banco (user decision, 2026-12-13: "Só marcar banco, sem tirar da
// lista", after Yasin Ayari and Zakaria Aboukhlal started on the bench
// in the official XI yet showed as normal candidates — the check only
// marked lesionado/suspenso/dúvida): a player who starts on the bench
// in the OFFICIAL XI stays in the list with his average and sequence,
// marked "Banco" (`unavailableReason: "banco"` on his own line, or on
// the embedded substitute's line when the probable substitute is the
// one benched), and earns neither the Regular seal nor the yellow
// highlight — the same treatment as dúvida. He is never removed and
// nobody is promoted in his place for being benched; a starter carries
// no mark. The detail the user asked for later the same day ("quem
// iria supostamente entrar no lugar, além de mostrar as médias tb"):
// the benched player's line may embed, in the same `substitute`
// field an unavailable starter uses, who entered in his place in the
// official XI (same function/position), with that player's own
// average and last-10-starts sequence in this stat. The page shows
// him in a sub-row below the benched player (small square indicator,
// name, position, average, sequence boxes), unless he already holds
// his own approved line in that market — then that line carries the
// "Provável substituto de X" seal and there is no sub-row. He is not
// added as a candidate of his own: the approved list does not change.
// When who entered cannot be identified with confidence, the line is
// saved with the "banco" mark only, no substitute invented. The mark only exists once the official XI is out, so it is
// match-day data: `stripReplacementLines` clears it (keeping the
// player) on matches not played today, like the substitute vehicle.
// Formation / defensive-depth layer (user approval, 2026-12-13, after
// Deportivo 1x1 Athletic: M. Loureiro, central centre-back of a back
// three, was highlighted in tackles and made 1, while L. Amatucci,
// left interior, made 3 — possession 29x71, crosses 2x37). The user's
// rule, in his words: when a stronger team faces a weaker one, the
// tackles tend to happen before the ball reaches the centre-back deep
// at the back — whoever is further forward in the containment is the
// one who can tackle. Each team may now carry its probable/confirmed
// `formation` (e.g. "5-3-2", "4-2-3-1") and each player line his
// `formationRole` inside it (central centre-back of a back three vs
// side centre-back of the three vs centre-back of a back four; left/
// right interior; wing-back vs full-back), collected by refreshMatches
// from the lineup source and confirmed/corrected by refreshLineups
// against the official XI. Both fields are optional and never
// invented: without a formation the client keeps the current
// behaviour exactly, and matches already saved without one stay as
// they are until a new pull. User refinement, same day — the final
// form of this layer: the reading happens in the existing ~1h
// official-lineup window, with starters and bench confirmed
// (refreshLineups confirms the formation and each role alongside
// the Banco/substitute marks; `lineupCheckedAt` is exposed to the
// client, and the layer only acts after that confirmation, never
// on the probable formation alone). A balanced match (jogo parelho)
// carries NO depth penalty at all — the deep centre-back keeps his
// normal chance to tackle, highlight and ordering exactly as
// before. Only a clear technical difference (one team dominates,
// read from the saved context: possession, shots, shots conceded,
// the dominance reading) prioritizes the dominated team's advanced
// players in tackles/fouls committed — full-backs, wing-backs and
// sometimes wingers, besides volantes/interiors — because the
// tackle happens before the ball reaches the deep centre-back,
// while the central centre-back, above all the central of a back
// three, loses priority and takes no yellow highlight on the
// unexpected crossing alone in that scenario (stronger proof
// releases him). The client (App.tsx) applies all of this silently
// — no new interface text, no internal language or odd on screen:
// the positive context adjustment goes in full to the advanced
// containment and does not rise (protected central) or rises far
// less (other centre-backs), and the silent ordering lifts the
// advanced containment above the central centre-back. Situação, zeros,
// function x market, Regular seal, Banco/Dúvida, top-8 tackles/fouls
// collection, starter-only and at most 5 shown are all unchanged.
// Extra pool in tackles/fouls + confronto as an entry layer (user
// approval, 2026-12-13, after João Mário — Fiorentina's left back,
// average 1,25/90, outside the saved top 5 — made 3 tackles against
// Parma facing the right wing-back Almqvist in a counter-attacking
// script): future pulls save up to 8 APPROVED candidates per team in
// tackles, fouls committed and fouls suffered (shots and shots
// outside the box stay at 5), evaluating down the MÉD ranking until
// the quota is filled or the current squad is exhausted, starter-only
// in the competition as always. The screen still shows at most 5:
// the client starts from the top 5 by average among the approved and
// a rank 6–8 candidate — already through situação, zeros and
// function, never dúvida/banco — displaces the weakest of the five
// only when the match pushes him up (a clear confronto direto in
// Desarmes, boost at least +10%, or a strong context push, raw
// Seal and yellow highlight keep their
// current rules; no new interface text. Matches already saved keep
// their top-5 lists until a future pull collects the wider pool —
// nothing stored is deleted or redone by this change.
// Same Melhores system defines the five shown (user order,
// 2026-12-18): collection quotas above are unchanged, but the
// client no longer starts from the top 5 by average with a
// rescue — it orders every approved candidate saved for the
// team/market by the Melhores criterion (strong profile first:
// highlight, Regular seal or value profile without a context
// barrier, available — with the 2026-12-18 line priority: 1,5
// is the main line, a 0,5 only counts as strong when the
// function is unexpected with proof in the sequence, 2,5 only
// exceptional; then line tier in that same order, highlight,
// seal, value score — which already carries function x market,
// confronto direto including the clear-matchup boost, depth and
// the highlight's −10% against-context floor — frequency on the
// seal/profile line and name) and shows the first five.
// Situação still comes first:
// lesionado/suspenso is never a candidate, dúvida/banco stay
// listed marked with no seal or highlight when they are among
// the five, an all-zero sequence never shows, and a substitute —
// of an unavailable starter or of a benched player — is judged
// only on his own numbers, once, never duplicated. The Melhores
// tab reads the strong players from that same ordered list.
// Each player line also carries his position (`position`, user request,
// 2026-12-10): the position he plays, shown under his name on the match
// page while the sequence stays in its own column beside it. The field
// is optional so rows saved before it existed still validate and render
// (without a position line) until the next pull fills it in.
// Positions always read in Portuguese (user request, 2026-12-10):
// StatsHub lists positions in English in some pulls and in Portuguese
// in others, so `normalizePosition` translates the known English
// wordings at save time and at read time (listMatches), covering rows
// already stored in English. The first map missed the compound
// formation codes StatsHub actually uses (LCB, RCDM, LST…), so the mix
// survived; the map is now exhaustive, with a decomposition fallback
// for any code left over. An unavailable starter's line also carries
// `unavailableReason` ("lesionado" | "suspenso" | "duvida", user
// request, 2026-12-10), shown next to his "Indisponível" mark.
// The unavailable starter himself is shown (user request, 2026-12-10):
// when an injured/suspended/doubtful player would have made a stat's
// top 5, his own line IS saved — with his own StatsHub numbers — and
// carries the probable replacement embedded in `substitute` (the
// replacement's name, position, average and sequence, also from
// StatsHub). The match page renders the starter's row like any other
// and reveals the substitute's data only when the user taps the ⓘ
// button next to the starter's name.
// `refreshMatches` starts a background agent
// task that browses both sources for the next matches and reports back
// through `saveMatchData`, which validates and upserts. The task saves
// INCREMENTALLY — one `saveMatchData` call per finished match — because
// the SDK caps the refresh's displayed running window at 5 minutes and
// a whole-window StatsHub pull does not fit in one task run: the old
// single save-at-the-end design lost every match whenever the task was
// cut short (the repeated failures of 2026-12-10). It also accepts
// a scoped redo (user request, 2026-12-10: "Refaça tudo mas contando os
// jogos a partir de amanhã, os de hoje pode deixar"): called with
// `fromDate` (tomorrow), it deletes the stored matches from that date
// onward — today's matches stay exactly as saved — and the pull covers
// only matches from that date forward; `saveMatchData` enforces the
// same floor through its `minDate` argument, so nothing dated before
// the floor is (re)saved by a scoped pull. A second flow,
// `refreshLineups` -> `saveLineupData`, re-checks each saved match about
// 1 hour before kickoff against the official XI (clubs' social media
// first, mirrored on SofaScore/UEFA) and corrects unavailable players and
// replacements, keeping the StatsHub numbers.

import { type ActionsModule } from "@hatch/space-sdk";
import {
  classifyTicketPicksForMatch,
  listTicketLineupAlerts,
  listTicketPicks,
  listTicketPicksForMatch,
  markTicketLineupAlertsNotified,
  syncTicket,
} from "./bilhete/acoes-bilhete";
import {
  listMatches,
  refreshMatches,
  saveMatchData,
} from "./coleta-futebol/acoes-futebol";
import {
  listNbaMatches,
  refreshNbaMatches,
  saveNbaMatchData,
} from "./coleta-nba/acoes-nba";
import { refreshLineups, saveLineupData } from "./escalacao/acoes-escalacao";
import {
  refreshAddedCompetitions,
  refreshHiddenFullBackShots,
  refreshReferee,
  saveHiddenFullBackShots,
  saveRefereeData,
} from "./reparos/acoes-reparos";

// Registro das ações publicadas (organização em pastas, etapa 2,
// 2026-12-21): as implementações vivem nas pastas por assunto —
// coleta-futebol, coleta-nba, escalacao, bilhete, reparos, prompts
// e guardas. Nomes, descrições e contratos são os mesmos de antes
// da quebra; aqui só se registra.
export const Actions = {
  syncTicket,
  listTicketPicks,
  listTicketPicksForMatch,
  classifyTicketPicksForMatch,
  listTicketLineupAlerts,
  markTicketLineupAlertsNotified,
  listMatches,
  listNbaMatches,
  saveNbaMatchData,
  refreshNbaMatches,
  refreshMatches,
  refreshAddedCompetitions,
  saveMatchData,
  refreshReferee,
  saveRefereeData,
  refreshHiddenFullBackShots,
  saveHiddenFullBackShots,
  refreshLineups,
  saveLineupData,
} satisfies ActionsModule;

// Ações publicadas da coleta de futebol: listar, disparar o pull
// e salvar os jogos coletados.

import {
  defineAction,
  finishBackgroundRefresh,
  refreshStatus,
  refreshStatusSchema,
  z,
} from "@hatch/space-sdk";
import { asc } from "drizzle-orm";
import {
  ADDED_LEAGUES,
  COVERED_LEAGUES,
  leagueRefreshKey,
  REFRESH_KEY,
} from "./ligas";
import { startMatchesPull } from "./pull-jogos";
import {
  pruneStoredMatches,
  stripFutureReplacements,
  upsertMatches,
} from "./salvar-jogos";
import { normalizeTeamLines } from "../guardas/posicoes";
import {
  matchInput,
  matchView,
  okResponse,
  type MatchInput,
} from "../guardas/schemas";
import { type RejectedEntry } from "../guardas/trava-nomes";
import * as schema from "../schema";
import { nowInSaoPaulo } from "../shared";

export const listMatches = defineAction({
    description:
      "Lists every stored match with both teams' players per stat (the page shows only who passes the user's entry rule — situação first (lesionado/suspenso never appears, dúvida appears marked and seal-less, and a player who starts on the bench in the official XI stays listed marked 'Banco' (unavailableReason 'banco'), also seal-less and without the yellow highlight, never removed for being benched, with who entered in his place embedded in his line's `substitute` when identified, shown below him with his average and sequence or sealed 'Provável substituto de X' when he already holds his own line in that market), the function x market matrix, and the zeros rule (at most 3 zeros in total, never 3 zeros in a row — except a player marked 'banco' with more than 3 zeros, who stays listed marked 'Banco' without seal, highlight, Melhores/Confronto presence or a '+ Bilhete' offer, like the NBA list, and except the football 0,5-line exception ordered 2026-12-18: exactly 4 zeros with a value profile on the 0,5 line in a truly unexpected function, low mean, 6 de 10, enters the list and the Melhores demoted below the 1,5 line, because the 0,5 odd only comes good with zeros in the sequence; a completely zeroed sequence stays out even on the bench, and dúvida with more than 3 zeros stays out) — with the Regular seal on who also passes the full profile + context; the stored lists may still carry the old top-5 lines, filtered on screen; newer pulls save up to 8 approved candidates in every displayed market (shot markets since 2026-12-18, Kaiki case — lateral/ala in Chutes passes the matrix at 70% on the 0.5 line with sequence mean at least 1.2, or by the hidden-profile method ordered 2026-12-19 (sequence mean 0.90–1.30, 0.5 line cleared in at least 8 de 10 in matches dated 2026-12-26 or later — 7 de 10 before that date, tightened by the user's 2026-12-21 order, never retroactively — at most 3 zeros, even under the 1.2 floor; saved inside the same up-to-8 Chutes quota, lists and Melhores display by the existing rules), and zagueiro never appears in a shot market, stored lines hidden, not deleted) and the page shows the 5 best per team/market by the same system as the Melhores tab (2026-12-18: strong profile first — highlight, Regular seal or value profile without a context barrier, available, and at least 70% frequency on the card line — 60% only on the football 0,5 line under the 4-zeros exception above (user orders 2026-12-18: the Melhores tab only shows 7/10 or better, every day, except that demoted 0,5 profile at 6/10; a highlight/value profile below 70% stays listed with its seal/highlight but is not strong and never becomes a Melhores card), with the line priority ordered 2026-12-18: the 1,5 line is the main one, a 0,5 only counts as strong when the function is unexpected with proof in the sequence (expected/secondary/unknown-function 0,5, however constant, stays out of the Melhores and does not lead a list), and 2,5 only on exceptional frequency — then line tier in that order (1,5, proven unexpected 0,5, exceptional 2,5, the rest), highlight, seal, value score, frequency on the seal/profile line and name; the Melhores tab reads the strong players from that same ordered list, with its stricter situação), and a benched player's substitute is judged as his own candidate on his own numbers, shown once in the five with the seal or in the sub-row below the benched player; in Süper Lig and Coppa Italia the page shows only Chutes and Chutes a gol (shots on target, `shotsOnTarget` — user correction 2026-12-13: shots from outside the box have no market there either) and in Europa League only Chutes and Chutes de fora da área, with any stored hidden lists (outside-box shots, tackles, fouls, dispossessed) kept hidden, while EFL Cup shows only Chutes, Faltas cometidas and Faltas sofridas — no tackles or shots-from-outside-the-box market since 2026-12-15, stored lists of those kept hidden — and Super League Grécia shows only Chutes — no fouls committed/suffered, tackles or shots-from-outside-the-box market since 2026-12-18, stored outside-box/tackles/fouls/dispossessed lists and team foul averages kept hidden, the Domínio block shows no team-foul rows there and the Confronto direto does not apply — and every other league shows all five and never shots on target), the dominance context and the appointed referee with his card averages when known, ordered by date and kickoff, plus the refresh status. Each team may also carry its probable/confirmed formation and each player line his formationRole inside it (2026-12-13 defensive-depth layer; optional, never invented, internal only — without a formation the page behaves exactly as before).",
    request: z.object({}),
    response: z.object({
      matches: z.array(matchView),
      status: refreshStatusSchema,
    }),
    async handler(ctx) {
      await pruneStoredMatches(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.matches)
        .orderBy(asc(schema.matches.date), asc(schema.matches.kickoff), asc(schema.matches.id));
      const today = nowInSaoPaulo().date;
      return {
        matches: rows.map((row) => {
          const rawParsed = JSON.parse(row.payload) as {
            home: MatchInput["home"];
            away: MatchInput["away"];
            referee?: MatchInput["referee"];
          };
          // Positions are normalized at read time as well, so matches
          // stored before the Portuguese normalization existed (with
          // positions in English) also display in Portuguese.
          const parsed = {
            home: normalizeTeamLines(rawParsed.home),
            away: normalizeTeamLines(rawParsed.away),
          };
          // Match-day-only replacements also apply to what is shown: a
          // future match saved earlier with replacement lines displays
          // them only once its day arrives (the stored row is untouched;
          // the ~1h lineup check re-saves it on match day anyway).
          const shown =
            row.date === today
              ? parsed
              : stripFutureReplacements(
                  {
                    league: row.league,
                    date: row.date,
                    kickoff: row.kickoff,
                    homeTeam: row.homeTeam,
                    awayTeam: row.awayTeam,
                    home: parsed.home,
                    away: parsed.away,
                  },
                  today,
                );
          return {
            id: row.id,
            league: row.league,
            date: row.date,
            kickoff: row.kickoff,
            homeTeam: row.homeTeam,
            awayTeam: row.awayTeam,
            note: row.note,
            sourceUrl: row.sourceUrl,
            referee: rawParsed.referee ?? null,
            home: shown.home,
            away: shown.away,
            updatedAt: row.updatedAt.toISOString(),
            lineupCheckedAt: row.lineupCheckedAt
              ? row.lineupCheckedAt.toISOString()
              : null,
          };
        }),
        status: await refreshStatus(ctx, REFRESH_KEY),
      };
    },
});

export const refreshMatches = defineAction({
    description:
      "Starts a background pull of upcoming matches (today through the next 7 days) in the user's leagues: averages and sequences from StatsHub counting ONLY each player's games in the match's own competition in which he was a STARTER (user order, 2026-12-13: last 10 starts, most recent first, via the StatsHub 'Escalação titular' / 'Só titular' filter — substitute appearances never enter the sequence, the average or the zeros rule; shorter than 10 when he has fewer starts there; applies to approved players, probable substitutes, unavailable-starter lines and the dispossessed lists, touches average included; matches already saved are not redone by this order), player positions always in Portuguese (translated when StatsHub shows them in English), probable lineups and absences from SofaScore (FotMob as fallback when SofaScore is blocked), with every displayed candidate's situação checked and rechecked near kickoff (probable then official lineup — a stale situação is not enough): lesionado/suspenso is never a candidate in any market, dúvida is saved marked (unavailableReason 'duvida') and never earns the Regular seal, a player benched in the official XI is saved marked (unavailableReason 'banco'), stays in the list with his numbers and earns neither the Regular seal nor the yellow highlight (never removed, nobody promoted in his place; starters carry no mark), with who entered in his place embedded in his line's `substitute` when identifiable with confidence from the official XI (same function/position; his own starter-only average and sequence in that stat; shown below the benched player, or with the 'Provável substituto de X' seal when he is himself among the 5 shown there (he is judged as his own candidate on his own numbers, 2026-12-18); no confident identification, Banco mark only, never invented), and substitutes — unavailable starters' and benched players' alike — are searched only for matches played today; each match also carries both teams' top-5 dispossessed ('desarmado') lists from StatsHub, which feed the position-against-position 'Confronto direto' crossing inside the Desarmes view (fouls suffered are never used as a substitute for it), and each team's dominance context in the match's competition (average possession %, shots per game, shots conceded per game, fouls committed per game and fouls suffered per game), which feeds the 'Domínio do confronto' block, the per-player context adjustment in every market (the dominated team's tackles/fouls committed and the dominant team's shots/shots on target/shots from outside the box/fouls suffered rise in expectation, capped at ±30%) and the Regular seal's foul filter (a fouls-suffered seal is barred when the opponent commits under 10 fouls per game, a fouls-committed seal when the player's own team does; exceptional 9-de-10 frequency releases); per match the flow is: find the appointed referee and his card averages on the StatsHub referee page (yellows/reds/penalties per game — no fouls-per-game average exists there, cards are the strictness proxy; null when not appointed yet), then the team context and dispossessed lists, then evaluate candidates beyond the top 5 by average in each market and save ONLY who passes the user's entry rule — situação, the function x market matrix (normal/moderado/fora bands by Portuguese position; moderado needs 8-de-10 on the 0.5 line, fora 9-de-10, with sequence-mean floors in the shot markets — except lateral/ala in Chutes since 2026-12-18, Kaiki case: 70% on the 0.5 line (5 de 7) with sequence mean at least 1.2 — plus, since 2026-12-19, the hidden-profile method (Zortea case): lateral/ala in Chutes with sequence mean 0.90–1.30, the 0.5 line cleared in at least 8 de 10 (80%, proportional in a shorter sequence) in matches dated 2026-12-26 or later — 7 de 10 (70%) in matches before that date, tightened by the user's 2026-12-21 order 'Coloca oito de dez', never retroactively — and at most 3 zeros also passes and is saved inside the up-to-8 Chutes quota even under the 1.2 floor, evaluating candidates beyond the top 5 by average as with every approved player; below 0.90 mean, below the match date's frequency floor or over 3 zeros still does not pass by this method and no other profile loosens; and zagueiro is out for good in Chutes, Chutes de fora da área and Chutes a gol since the same day, no proof or 0.5-line exception releases him, stored lines stay saved and hidden) and the zeros rule (at least 7 starts in the competition, at most 3 zeros in total and never 3 zeros in a row; the full Regular profile + dominance/team-fouls/referee context earn the Regular seal on screen, they do not bar entry) — up to 8 approved candidates per team in every displayed market (tackles/fouls widened 2026-12-13, shot markets widened 2026-12-18 after Kaiki was cut by the old top-5 shot quota; the page still shows at most the 5 best per team/market by the same system as the Melhores tab, 2026-12-18), fewer when fewer pass; the task saves INCREMENTALLY through saveMatchData — one call per finished match, favorites and earliest matches first — so a pull cut short partway keeps every match it already saved instead of losing all of them. With the optional `fromDate` (YYYY-MM-DD, a future date) it runs a scoped redo instead: stored matches from that date onward are deleted first — today's matches are left exactly as saved — and the pull covers only matches from that date forward, saving through saveMatchData with the same date as `minDate`. With the optional `league` (one of the covered leagues) it runs a league-scoped pull instead: a dedicated task that pulls ONLY that league's matches in the window, so the league gets the whole task budget instead of competing with every other league and the favorites-first order (the fix for the Bundesliga starvation diagnosed on 2026-12-11); the task saves through saveMatchData with the same name as `onlyLeague`. In the general pull, leagues that currently have no stored match are named in the task message as first priority, so a league left empty by one run is covered first by the next. With `league` AND `match` together it runs a per-match pull instead (the fix for the league-scoped Bundesliga task that still expired before saving anything, diagnosed 2026-12-11): the task pulls exactly ONE match — the one named in `match` — opening its pre-resolved StatsHub fixture URL (passed in the task message) directly instead of discovering the league's fixture list cold, and saves it immediately through saveMatchData with the same `onlyLeague`, so each match gets its own task and its own 5-minute window and the league's matches enter one at a time. Shots-only leagues (user orders, 2026-12-13): Süper Lig and Coppa Italia have no tackles/fouls market and no shots-from-outside-the-box market either, so only Chutes and Chutes a gol (shots on target) are pulled and shown there — like Europa League since 2026-12-10, which keeps Chutes and Chutes de fora da área and never collects shots on target (up to 8 approved per team in each shot market, starter-only, situação/substitute/Banco, formation/role, team context and referee as usual; in Coppa Italia the sample comes from each team's main league, in Süper Lig from the Süper Lig itself); the hidden lists are not collected and save as empty lists, and any already stored stay saved but hidden. EFL Cup pulls only shots, fouls committed and fouls suffered since 2026-12-15 (no tackles/outside-box market, no dispossessed/Confronto direto, no shots on target; stored hidden lists are preserved). Super League Grécia pulls only shots since 2026-12-18 (no fouls committed/suffered, tackles or shots-from-outside-the-box market — those lists and dispossessed save empty and are no longer collected, nor are the teams' fouls-per-game context numbers; stored outside-box/tackles/fouls/dispossessed data is preserved, hidden). Every other league keeps all five stats, the top-8 approved pool in every market and the Confronto direto, without shots on target. Copa del Rey was removed on 2026-12-15 (user order: no market for that championship) — it is not a covered league, its stored matches are deleted, and no pull collects it.",
    request: z.object({
      fromDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      league: z.enum(COVERED_LEAGUES).optional(),
      // Per-match mode (used together with `league`): pull exactly this
      // one match. Its StatsHub fixture URL was resolved beforehand and
      // is passed in the task message, so the task opens the match page
      // directly instead of discovering the league's fixture list cold.
      match: z
        .object({
          homeTeam: z.string().min(1).max(60),
          awayTeam: z.string().min(1).max(60),
          date: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/),
          kickoff: z.string().min(1).max(12),
          sourceUrl: z.string().url().max(400),
        })
        .optional(),
    }),
    response: z.object({ status: refreshStatusSchema }),
    async handler(ctx, args) {
      return { status: await startMatchesPull(ctx, args) };
    },
});

export const saveMatchData = defineAction({
    description:
      "Saves matches pulled from StatsHub by the refresh task: validates each match and upserts it by date + teams. The refresh task calls this once per finished match (incremental saving), so repeated calls during one pull are expected and each one lands immediately. Each match may carry the optional appointed `referee` ({ name, yellowPerGame, redPerGame, penaltiesPerGame }, null when not appointed yet); existing calls without it keep working, and a re-save without a referee never wipes a stored one. Player lists hold only who passed the approval rule (up to 8 approved candidates per team in every displayed market — tackles/fouls since 2026-12-13, shot markets since 2026-12-18, Kaiki case; the page shows at most 5; a zagueiro is never approved in a shot market since 2026-12-18, stored lines of his there stay saved and hidden), with averages/sequences from new collections counting only games the player started in the match's competition (2026-12-13 starter-only order). Situação marks travel on each player line's `unavailableReason`: 'lesionado'/'suspenso' (never a candidate), 'duvida' (listed marked, seal-less) and 'banco' (2026-12-13: started on the bench in the official XI — stays listed marked 'Banco' with his numbers, no Regular seal, no yellow highlight, never removed or replaced for being benched; the embedded substitute's line accepts the same marks). A 'banco' line may carry an embedded `substitute` — who entered in his place in the official XI, with his own average and sequence in that stat (2026-12-13) — shown below the benched player, or carrying the 'Provável substituto de X' seal when he already holds his own approved line in that market; absent when who entered could not be identified with confidence. On a match not played today the 'banco' mark and its substitute are cleared before saving (the player stays), since the official XI only exists on match day. Unavailable-starter lines (with an embedded `substitute`) are match-day-only: on a match not played today they are stripped before saving. The optional `minDate` (YYYY-MM-DD) is the floor of a scoped redo pull: matches dated before it are discarded, so a redo from tomorrow never overwrites today's stored matches. The optional `onlyLeague` is the guard of a league-scoped pull: matches whose league differs from it are discarded, so that pull can only ever write its own league's matches. Copa del Rey matches are always discarded (championship removed 2026-12-15, no market), so a pull still in flight cannot bring it back. Each team may carry its probable formation (home.formation/away.formation, e.g. '5-3-2', null when the lineup source does not publish it) and each player line his formationRole inside it (central centre-back of a back three vs side centre-back vs back-four centre-back; interior; wing-back vs full-back) — optional, never invented, internal algorithm fields only. In the leagues with hidden markets a re-save never deletes stored hidden data (outside-box shots, tackles, fouls and dispossessed in Süper Lig and Coppa Italia; tackles, fouls and dispossessed in Europa League; tackles, outside-box shots and dispossessed in EFL Cup; outside-box shots, tackles, fouls committed/suffered and dispossessed — player lists and team foul averages alike — in Super League Grécia since 2026-12-18; shots on target everywhere else): non-empty stored lists win over the empty ones a shots-only pull sends, and a save that does not carry `shotsOnTarget` at all never wipes a stored one, so the hidden data stays saved. Name guard (2026-12-18): send each team's full current roster as homeRoster/awayRoster; every player/substitute name is validated against it before saving — hybrid names (roster surname, different first name), off-roster names and duplicate identical sequences in the same team/market are rejected, never stored, and returned in the response's `rejected` list with the reason; an initial/surname is expanded to a full name only with exactly one roster candidate, otherwise the original form is kept.",
    request: z.object({
      matches: z.array(matchInput).min(1).max(20),
      minDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      onlyLeague: z.enum(COVERED_LEAGUES).optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      let saved = 0;
      let rejected: RejectedEntry[] = [];
      const minDate = args.minDate;
      const onlyLeague = args.onlyLeague;
      const list = args.matches.filter(
        (m) =>
          (minDate === undefined || m.date >= minDate) &&
          (onlyLeague === undefined || m.league === onlyLeague),
      );
      const status = await finishBackgroundRefresh(ctx, REFRESH_KEY, {
        data: list,
        label: "jogos",
        save: async (list) => {
          const result = await upsertMatches(ctx, list, {
            todayOnlyReplacements: true,
            rosterMode: "required",
          });
          saved = result.saved;
          rejected = result.rejected;
        },
      });
      void status;
      // A league-scoped save from one of the added competitions also
      // settles that competition's own pull status (its separate task
      // runs under leagueRefreshKey); the matches themselves were
      // already upserted above, so this only records the outcome.
      if (
        onlyLeague !== undefined &&
        (ADDED_LEAGUES as readonly string[]).includes(onlyLeague)
      ) {
        await finishBackgroundRefresh(ctx, leagueRefreshKey(onlyLeague), {
          data: list,
          label: "jogos",
          save: async () => {},
        });
      }
      ctx.invalidateQueries();
      return { ok: true, saved, rejected };
    },
});

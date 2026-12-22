// Ações publicadas da NBA: listar, salvar e disparar a coleta.

import { defineAction, z } from "@hatch/space-sdk";
import { asc, gte, lt } from "drizzle-orm";
import { nbaExampleMatch } from "./jogo-exemplo";
import { addDaysIso } from "./espn";
import { pullNbaMatches, upsertNbaMatch } from "./salvar-nba";
import {
  nbaMatchInput,
  nbaMatchView,
  okResponse,
  type NbaMatchInput,
} from "../guardas/schemas";
import { type RejectedEntry } from "../guardas/trava-nomes";
import * as schema from "../schema";
import { nowInSaoPaulo } from "../shared";

export const listNbaMatches = defineAction({
    description:
      "Lists the stored NBA games (today onward, America/Sao_Paulo; a game stays listed for its whole day and leaves at the day rollover, like football), each with both teams' points per game and players carrying a last-10 sequence per market (pontos, assistências, rebotes, tentativas de 3, tentativas de 2, 3 convertidos, 2 convertidos — most recent first — plus, when collected, the Melhores-tab-only faltas pessoais `personalFouls` and lances livres convertidos `freeThrowsMade` of the same games, absent on rows saved before 2026-12-19 until the next refresh fills them) plus, when collected, `minutes`: the minutes played in those same games, aligned index by index with the sequences (absent on rows saved before minutes were collected and on any player whose minutes could not be aligned with certainty), unavailable players (lesionado/suspenso) with their probable substitute embedded. On screen the game list hides, per market, completely zeroed players and anyone with more than 3 zeros in that market's sequence (user order 2026-12-18, same cut as the Melhores tab), except the pinned unavailable player and a player marked 'banco', who stay visible marked; stored data is untouched. While no real NBA collection has been saved yet, returns the approved prototype's example game (Lakers x Celtics) flagged example: true, labeled 'dados de exemplo' on screen; the first saveNbaMatchData replaces it.",
    request: z.object({}),
    response: z.object({ matches: z.array(nbaMatchView) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const today = nowInSaoPaulo().date;
      await db
        .delete(schema.nbaMatches)
        .where(lt(schema.nbaMatches.date, today));
      const rows = await db
        .select()
        .from(schema.nbaMatches)
        .orderBy(
          asc(schema.nbaMatches.date),
          asc(schema.nbaMatches.kickoff),
          asc(schema.nbaMatches.id),
        );
      if (rows.length === 0) {
        return { matches: [nbaExampleMatch(today)] };
      }
      return {
        matches: rows.map((row) => {
          const parsed = JSON.parse(row.payload) as {
            home: NbaMatchInput["home"];
            away: NbaMatchInput["away"];
          };
          return {
            id: row.id,
            date: row.date,
            kickoff: row.kickoff,
            homeTeam: row.homeTeam,
            awayTeam: row.awayTeam,
            note: row.note,
            sourceUrl: row.sourceUrl,
            example: false,
            home: parsed.home,
            away: parsed.away,
            updatedAt: row.updatedAt.toISOString(),
          };
        }),
      };
    },
});

export const saveNbaMatchData = defineAction({
    description:
      "Saves real NBA games (the collection that replaces the example game): upserts by date + teams. Each game carries date (YYYY-MM-DD, America/Sao_Paulo), kickoff ('22h30'), homeTeam, awayTeam, optional note/sourceUrl, and home/away teams with pointsPerGame (team points per game, null when unpublished) and players (up to 15 per team). Each player: name, position in Portuguese (Armador, Ala-armador, Ala, Ala-pivô, Pivô), stats with one last-10 sequence per market — points, assists, rebounds, threeAttempts, twoAttempts, threeMade, twoMade, plus the Melhores-tab-only personalFouls and freeThrowsMade (free throws made, not attempts) of the same games when collected — most recent game first, shorter than 10 only when he played fewer, never padded, and optional `minutes` with the minutes played in those same games aligned index by index (same length as the sequences — misaligned saves are rejected; omit minutes when they cannot be aligned with certainty, never invent); unavailableReason 'lesionado'/'suspenso' pins him at the top of his team with the probable substitute embedded in `substitute` (name, position, same sequences and his aligned `minutes` when known; omit when who steps in is not identifiable — never invent), 'duvida'/'banco' keep him in the ranking marked. The page derives each player's average and how many of the last 10 cleared the user-chosen line, reordering by hits — averages are not saved. Call once per finished game (incremental saving). Name guard (2026-12-18): send each team's full current roster as homeRoster/awayRoster; every player/substitute name is validated against it before saving — hybrid names (roster surname, different first name), off-roster names and duplicate identical sequences in the same team are rejected, never stored, and returned in the response's `rejected` list with the reason; an initial/surname is expanded to a full name only with exactly one roster candidate, otherwise the original form is kept. The ESPN pull (refreshNbaMatches) validates by construction and saves colliding short names under the athlete's full roster name.",
    request: z.object({
      matches: z.array(nbaMatchInput).min(1).max(20),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      let saved = 0;
      const rejected: RejectedEntry[] = [];
      for (const m of args.matches) {
        if (
          (m.homeRoster?.length ?? 0) < 12 ||
          (m.awayRoster?.length ?? 0) < 12
        ) {
          rejected.push({
            team:
              (m.homeRoster?.length ?? 0) < 12 ? m.homeTeam : m.awayTeam,
            market: "elenco",
            name: "",
            reason:
              "elenco atual do time não enviado ou incompleto: jogo não salvo, nomes não validados não entram",
          });
          continue;
        }
        // Name guard (2026-12-18), same as football: validate
        // against the current roster sent with the game, reject
        // hybrids/off-roster names and duplicate identical
        // sequences, and report them in `rejected`. O upsert em
        // si é o mesmo do pull da ESPN (upsertNbaMatch).
        await upsertNbaMatch(ctx, m, rejected, { requireRoster: true });
        saved += 1;
      }
      ctx.invalidateQueries();
      return { ok: true, saved, rejected };
    },
});

// One pull at a time per worker: opening the NBA list twice (or the
// post-submit pull racing the first open) shares the same run.
let nbaPullInFlight: Promise<{ saved: number; games: number }> | null = null;

export const refreshNbaMatches = defineAction({
    description:
      "Pulls every available NBA game in the football window (today through 7 days ahead, America/Sao_Paulo) from ESPN's public API and saves each game with both teams' points per game and rotation players (up to 15 per team, most minutes in their last 10 appearances first), each carrying a last-10 sequence per market — pontos, assistências, rebotes, tentativas de 3, tentativas de 2, 3 convertidos, 2 convertidos, plus the Melhores-tab-only faltas pessoais and lances livres convertidos (free throws made) since 2026-12-19, most recent first, regular season only, plus `minutes` — the minutes played in those same games, aligned index by index from the same ESPN game-log lines; 2-point numbers derive from FG minus 3PT as published. ESPN injury status maps Out to 'lesionado' (pinned at the top of his team) and Day-To-Day to 'duvida' (marked in the ranking); no probable substitute is identified by the source, so none is invented. Games save day by day, today first, replacing the prototype example game; games that left the schedule are removed and past games pruned. Without `force`, a pull fresher than 2 hours that already covers the window is skipped (skipped: true), so opening the NBA list can call this safely; `days` narrows the window (default 8 calendar days: today + 7).",
    request: z.object({
      force: z.boolean().optional(),
      days: z.number().int().min(1).max(8).optional(),
    }),
    response: z.object({
      ok: z.literal(true),
      saved: z.number(),
      games: z.number(),
      skipped: z.boolean(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; saved: number; games: number; skipped: boolean }> {
      const days = args.days ?? 8;
      if (!args.force) {
        const db = ctx.db<typeof schema>();
        const today = nowInSaoPaulo().date;
        const rows = await db
          .select({
            date: schema.nbaMatches.date,
            updatedAt: schema.nbaMatches.updatedAt,
          })
          .from(schema.nbaMatches)
          .where(gte(schema.nbaMatches.date, today));
        const newest = rows.reduce(
          (max, row) => Math.max(max, row.updatedAt.getTime()),
          0,
        );
        const coversWindow = rows.some(
          (row) => row.date >= addDaysIso(today, days - 2),
        );
        if (
          rows.length > 0 &&
          coversWindow &&
          Date.now() - newest < 2 * 60 * 60 * 1000
        ) {
          return { ok: true, saved: 0, games: rows.length, skipped: true };
        }
      }
      if (!nbaPullInFlight) {
        nbaPullInFlight = pullNbaMatches(ctx, days).finally(() => {
          nbaPullInFlight = null;
        });
      }
      const result = await nbaPullInFlight;
      return { ok: true, ...result, skipped: false };
    },
});

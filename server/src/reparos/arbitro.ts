// Reparo do árbitro: merge só do árbitro no jogo já salvo.

import { z, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import { isRemovedLeague } from "../coleta-futebol/ligas";
import { matchKeyOf } from "../coleta-futebol/salvar-jogos";
import { normalizeTeamLines } from "../guardas/posicoes";
import { refereeLine, type MatchInput } from "../guardas/schemas";
import * as schema from "../schema";
import { nameKey } from "../shared";

// One match's appointed referee, as pulled by the backfill task
// (`refreshReferee`): only the referee travels, so merging him can
// never touch the match's player numbers — that is how a stored
// match gains its referee later (appointments often come out after
// the match was first pulled) without a re-pull.
export const refereeInput = z.object({
  league: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kickoff: z.string().min(1).max(12),
  homeTeam: z.string().min(1).max(60),
  awayTeam: z.string().min(1).max(60),
  referee: refereeLine,
});

type RefereeInput = z.infer<typeof refereeInput>;

// Merge backfilled referees into the stored payloads, preserving
// every player list and context exactly as saved. The merge is field
// by field over the averages: a number the backfill could not find
// this time (null) never wipes a number already stored for the same
// referee; a different referee name replaces the whole line (the
// appointment changed). A match that is no longer stored is skipped.
export async function mergeReferee(
  ctx: Ctx,
  list: RefereeInput[],
): Promise<number> {
  const db = ctx.db<typeof schema>();
  let saved = 0;
  for (const item of list) {
    const key = matchKeyOf(item);
    const rows = await db
      .select()
      .from(schema.matches)
      .where(eq(schema.matches.matchKey, key));
    const row = rows[0];
    if (!row || isRemovedLeague(row.league)) continue;
    const parsed = JSON.parse(row.payload) as {
      home: MatchInput["home"];
      away: MatchInput["away"];
      referee?: MatchInput["referee"];
    };
    const stored = parsed.referee ?? null;
    const sameReferee =
      stored !== null &&
      nameKey(stored.name) === nameKey(item.referee.name);
    const referee = sameReferee
      ? {
          name: item.referee.name,
          yellowPerGame: item.referee.yellowPerGame ?? stored.yellowPerGame ?? null,
          redPerGame: item.referee.redPerGame ?? stored.redPerGame ?? null,
          penaltiesPerGame:
            item.referee.penaltiesPerGame ?? stored.penaltiesPerGame ?? null,
        }
      : {
          name: item.referee.name,
          yellowPerGame: item.referee.yellowPerGame ?? null,
          redPerGame: item.referee.redPerGame ?? null,
          penaltiesPerGame: item.referee.penaltiesPerGame ?? null,
        };
    const payload = JSON.stringify({
      home: normalizeTeamLines(parsed.home),
      away: normalizeTeamLines(parsed.away),
      referee,
    });
    await db
      .update(schema.matches)
      .set({ payload, updatedAt: new Date() })
      .where(eq(schema.matches.matchKey, key));
    saved += 1;
  }
  return saved;
}

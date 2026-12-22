// Schemas zod de entrada/saída: jogos de futebol e da NBA.

import { z } from "@hatch/space-sdk";

// The probable replacement of an unavailable starter, embedded in the
// starter's own line (user request, 2026-12-10): his name, position,
// average and sequence (all from StatsHub), revealed on the match page
// only when the user taps the ⓘ button next to the starter's name. A
// replacement's numbers are kept even with a tiny sample or a low
// average — that exception applies to replacements only, never to
// regular lines.
const substituteLine = z.object({
  name: z.string().min(1).max(80),
  position: z.string().min(1).max(40).nullable().optional(),
  // His role inside the team's formation (2026-12-13, Loureiro x
  // Amatucci), same vocabulary as the starter line's formationRole
  // below. Optional/nullable — absent when the lineup source does
  // not make it knowable; never invented.
  formationRole: z.string().min(1).max(60).nullable().optional(),
  average: z.number().min(0).max(30),
  sequence: z.array(z.number().int().min(0).max(30)).min(1).max(10),
  // The substitute's own situação (user request, 2026-12-12): situação
  // is the first layer for every candidate, substitutes included — a
  // lesionado/suspenso substitute never appears, a dúvida one appears
  // marked and never earns the Regular seal; "banco" (2026-12-13: he
  // starts on the bench in the official XI) also appears marked
  // "Banco", seal-less and without the yellow highlight, never removed.
  unavailableReason: z.enum(["lesionado", "suspenso", "duvida", "banco"]).nullable().optional(),
  // Same touches-per-game context as the starter line, when the
  // substitute is embedded in a `dispossessed` line.
  touchesAverage: z.number().min(0).max(200).nullable().optional(),
});

export const playerLine = z.object({
  name: z.string().min(1).max(80),
  // The position the player plays (e.g. "Atacante", "Meia", "Lateral",
  // "Zagueiro", "Goleiro"), as listed for him on StatsHub. Shown under
  // the player's name on the match page (user request, 2026-12-10).
  // Optional/nullable so rows saved before this field existed still load.
  position: z.string().min(1).max(40).nullable().optional(),
  // The player's role inside his team's formation (user approval,
  // 2026-12-13, after Deportivo 1x1 Athletic — Loureiro, central
  // centre-back of a back three, highlighted in tackles, made 1;
  // Amatucci, left interior, made 3): "Zagueiro central de linha de
  // três" vs "Zagueiro esquerdo/direito de linha de três" vs
  // "Zagueiro de linha de quatro"; "Interior esquerdo/direito";
  // "Ala esquerdo/direito" vs "Lateral esquerdo/direito"; "Volante".
  // Internal algorithm field only — never rendered as new interface
  // text. It decides, in tackles/fouls committed under a
  // dominance-against script, who receives the positive context
  // adjustment (the advanced containment) and who does not (the
  // protected central centre-back), the silent ordering, and the
  // yellow-highlight bar for the protected central. Optional/
  // nullable: absent when the lineup source does not publish the
  // formation or the role cannot be known — never invented, and
  // without it (and the team formation) behaviour is unchanged.
  formationRole: z.string().min(1).max(60).nullable().optional(),
  average: z.number().min(0).max(30),
  sequence: z.array(z.number().int().min(0).max(30)).min(1).max(10),
  // On the line of an unavailable starter (injured, suspended) who
  // would have made the top 5: his probable replacement and the
  // replacement's own StatsHub numbers. Also on the line of a player
  // marked "banco" (2026-12-13): who entered in his place in the
  // official XI, with that player's own numbers in this stat, shown
  // below the benched player (or sealed on his own line when he
  // already holds one in this market); absent when who entered could
  // not be identified with confidence. Either way the line's own
  // player keeps his numbers; nobody is removed for being benched.
  substitute: substituteLine.nullable().optional(),
  // The player's situação (user requests, 2026-12-10 and 2026-12-13):
  // "lesionado" (injured), "suspenso" (suspended), "duvida" (strong
  // doubt) or "banco" (starts on the bench in the official XI — he
  // stays listed, marked "Banco", seal-less, never removed), as
  // listed by the lineup source (SofaScore / fallback). Shown next to the
  // "Indisponível" mark on the match page. Optional/nullable so lines
  // saved before this field existed still load (plain "Indisponível").
  unavailableReason: z.enum(["lesionado", "suspenso", "duvida", "banco"]).nullable().optional(),
  // Touches on the ball per game (StatsHub "Touches"), collected only
  // on `dispossessed` lines (user request, 2026-12-12): how much the
  // player is on the ball is the context for how often he is
  // dispossessed, shown in the "Confronto direto" block. Optional/
  // nullable — absent when StatsHub does not publish it.
  touchesAverage: z.number().min(0).max(200).nullable().optional(),
});

// Up to 8 approved candidates per displayed stat (shot stats
// included since 2026-12-18, Kaiki case; só quem passa na regra
// de entrada — user decisions, 2026-12-12, 2026-12-13 and
// 2026-12-18: future pulls evaluate
// candidates beyond the top 5 by average and save only who passes
// it; the screen shows the 5 best of them by the Melhores system,
// user order 2026-12-18), plus
// room for unavailable-starter vehicle lines (marked with
// `substitute`, match-day only: the starter himself never shows, his
// probable substitute shows only if he himself passes, and the page
// counts how many unavailable starters were hidden) — hence caps of
// 12/15 rather than 8, so several vehicles can never make a whole
// match fail validation.
//
// `dispossessed` (user request, 2026-12-12: "confronto direto" de
// desarmes) is the top 5 of each team by times dispossessed / losing
// the ball per game (StatsHub "Dispossessed"), with the same average +
// last-games sequence shape as the other stats. It is NOT a sixth stat
// tab: the match page uses it only inside the Desarmes view, crossing
// each tackler with the opponent he faces on the same side of the
// pitch, comparing that opponent's dispossessed average with the
// tackler's own tackle average. Optional so rows saved before it
// existed still validate; until a match's lists are backfilled
// (`refreshDispossessed`) or re-pulled, the page shows no confronto
// block for it — fouls suffered are never used as a substitute.
// Team context for the dominance index (user request, 2026-12-12):
// the team's averages IN THE MATCH'S COMPETITION — possession (%),
// shots per game, shots conceded per game, plus fouls committed and
// fouls suffered per game (added the same day, from the reds analysis:
// a fouls market only exists if the teams involved actually foul).
// Each field is nullable: a source that does not publish one of them
// saves null for it, never an estimate, and the page only builds the
// index — and only applies the foul filter — from what exists.
const teamContext = z.object({
  possessionPct: z.number().min(0).max(100).nullable().optional(),
  shotsForPerGame: z.number().min(0).max(40).nullable().optional(),
  shotsAgainstPerGame: z.number().min(0).max(40).nullable().optional(),
  foulsCommittedPerGame: z.number().min(0).max(40).nullable().optional(),
  foulsSufferedPerGame: z.number().min(0).max(40).nullable().optional(),
});

const teamLines = z.object({
  shots: z.array(playerLine).max(12),
  // Chutes a gol (user correction, 2026-12-13): only Süper Lig and
  // Coppa Italia collect/show it, in place of shots
  // from outside the box. Optional so rows saved before it existed —
  // and every other league, which never collects it — still validate;
  // normalizeTeamLines fills a missing list with [] so the client
  // always sees the field.
  shotsOnTarget: z.array(playerLine).max(12).optional(),
  shotsOutsideBox: z.array(playerLine).max(12),
  tackles: z.array(playerLine).max(15),
  foulsCommitted: z.array(playerLine).max(15),
  foulsSuffered: z.array(playerLine).max(15),
  dispossessed: z.array(playerLine).max(12).optional(),
  // Dominance context (see teamContext above). Optional/nullable so
  // rows saved before it existed still validate; they show no
  // dominance block until backfilled or re-pulled.
  context: teamContext.nullable().optional(),
  // The team's probable (refreshMatches) or confirmed (refreshLineups,
  // official XI) formation, e.g. "5-3-2" or "4-2-3-1" (user approval,
  // 2026-12-13, the Loureiro x Amatucci defensive-depth layer — see
  // formationRole on the player line). Optional/nullable: null when
  // the lineup source does not publish it, never invented; without
  // it the depth layer does not act and behaviour is exactly as
  // before. Internal only — not rendered as new interface text.
  formation: z
    .string()
    .regex(/^[1-6](-[1-6]){2,4}$/)
    .nullable()
    .optional(),
});

// The appointed referee and his card averages (user request,
// 2026-12-12, the referee layer of the algorithm): name, yellow cards
// per game, red cards per game and penalties per game when the
// source publishes them — the StatsHub referee page carries yellows,
// reds and penalties per game, but NO fouls-per-game average was
// found there, so cards are the available proxy for how strict he
// is and no fouls number is ever invented for him. Optional/nullable
// as a whole: a match whose referee is not appointed yet saves null
// and the layer simply does not act. The averages feed the fouls
// markets' context filter (a lenient referee bars, a strict one
// releases the dominance/team-fouls barriers — see App.tsx).
export const refereeLine = z.object({
  name: z.string().min(1).max(80),
  yellowPerGame: z.number().min(0).max(20).nullable().optional(),
  redPerGame: z.number().min(0).max(5).nullable().optional(),
  penaltiesPerGame: z.number().min(0).max(5).nullable().optional(),
});

// Current-roster names for the name guard (2026-12-18, see
// NAME_GUARD_RULE_PT): the collection task sends each team's full
// current roster with the match and the server validates every
// player name against it before saving. Optional in the schema
// only so the shape parses; the guard itself rejects every line
// of a team whose roster is missing or incomplete on a collection
// save (the lineup check may re-save names already stored without
// a roster, but a NEW name there also needs the roster).
const rosterNames = z.array(z.string().min(1).max(80)).max(60).optional();

export const matchInput = z.object({
  league: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kickoff: z.string().min(1).max(12),
  homeTeam: z.string().min(1).max(60),
  awayTeam: z.string().min(1).max(60),
  note: z.string().max(600).nullable().optional(),
  sourceUrl: z.string().url().max(400).nullable().optional(),
  referee: refereeLine.nullable().optional(),
  home: teamLines,
  away: teamLines,
  homeRoster: rosterNames,
  awayRoster: rosterNames,
});

export type MatchInput = z.infer<typeof matchInput>;

export const matchView = matchInput.extend({
  id: z.number(),
  note: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  updatedAt: z.string(),
  // When the ~1h official-lineup check confirmed this match (null
  // until then). The defensive-depth layer (2026-12-13) only acts
  // after this confirmation — starters/bench and the confirmed
  // formation known — never on the probable formation alone.
  lineupCheckedAt: z.string().nullable(),
});

// Entries the name guard rejected on a save (2026-12-18): the save
// still lands for everything else, and the caller reads `rejected`
// to fix the name against the current roster and re-send.
export const rejectedEntry = z.object({
  team: z.string(),
  market: z.string(),
  name: z.string(),
  reason: z.string(),
});

export const okResponse = z.object({
  ok: z.literal(true),
  saved: z.number(),
  rejected: z.array(rejectedEntry).optional(),
});

// ---------------------------------------------------------------------
// NBA (user approval 2026-12-17: "NBA linha 6 aprovada" -> "Aplica a
// NBA no app real"). Second sport beside football, same structure:
// game list by day, then a match page where the user picks a market
// and a line ("mais de X") and the players reorder by how many of
// their last 10 games cleared that line. Markets, in the user's
// order: Pontos, Assistências, Rebotes, Tentativas de 3, Tentativas
// de 2, 3 convertidos, 2 convertidos. Since
// 2026-12-19 (user order, scope corrected the same day: "é mercado
// NBA na aba Melhores. Não precisa mexer listas página jogo") each
// player also carries personal fouls and free throws made —
// markets of the Melhores tab only, never buttons on the game
// page; the under of assists/rebounds likewise returned only in
// the Melhores (client/src/algorithms/nba.ts). Each player carries one
// last-10 sequence per market (most recent first); the average and
// the x/10 hits are derived on screen from the sequence and the
// chosen line, never stored. An unavailable player (lesionado/
// suspenso) stays pinned at the top of his team with his probable
// substitute embedded (arrow row below him, as in the prototype);
// dúvida/banco stay in the ranking, marked. Each team carries its
// points per game, shown in the match header. Until the first real
// collection is saved through saveNbaMatchData, listNbaMatches
// serves the approved prototype's example game (Lakers x Celtics),
// flagged `example: true` and labeled "dados de exemplo" on screen —
// it is never written to the database, and the first real save
// replaces it.
const nbaSequence = z.array(z.number().int().min(0).max(100)).min(1).max(10);

export const nbaStats = z.object({
  points: nbaSequence,
  assists: nbaSequence,
  rebounds: nbaSequence,
  threeAttempts: nbaSequence,
  twoAttempts: nbaSequence,
  threeMade: nbaSequence,
  twoMade: nbaSequence,
  // Melhores-only markets (user order 2026-12-19): personal fouls
  // and free throws MADE ("lances livres" — the made side of the
  // ESPN freeThrowsMade-freeThrowsAttempted pair, not attempts),
  // same last-10 games aligned index by index. Optional: rows
  // saved before this collection (and manual saves without them)
  // stay valid and simply mount no Melhores card in these markets
  // until the next ESPN refresh fills
  // them; the ESPN collection always saves both.
  personalFouls: nbaSequence.optional(),
  freeThrowsMade: nbaSequence.optional(),
});

// Minutes played in each game of the sequence (user order via
// Sophie, 2026-12-17: collect NBA minutes for the minutes/rotation
// layer of algoritmo-nba.md): aligned index by index with the
// stat sequences — minutes[i] is the minutes of the same game as
// stats.points[i] — most recent first, same length. Optional:
// payloads saved before this collection have no minutes and stay
// valid, and a player whose minutes cannot be aligned with
// certainty to his saved sequence is left without minutes, never
// filled by guess. The internal minutes/rotation reading lives in
// client/src/algorithms/nba.ts; nothing on screen changed.
const nbaMinutes = z.array(z.number().min(0).max(65)).min(1).max(10);

// One game per index across every market: every sequence present
// (the seven game-page markets, the Melhores-only fouls/free
// throws when collected, and the minutes when present) must have
// the same length, or the index-by-index alignment the minutes
// layer and the Melhores cards rely on is broken.
function nbaAligned(entry: {
  stats: z.infer<typeof nbaStats>;
  minutes?: number[];
}): boolean {
  const length = entry.stats.points.length;
  return (
    Object.values(entry.stats).every(
      (seq) => seq === undefined || seq.length === length,
    ) &&
    (entry.minutes === undefined || entry.minutes.length === length)
  );
}

const nbaAlignedMessage =
  "sequências desalinhadas: os mercados presentes (e os minutos, quando presentes) precisam ter o mesmo comprimento, jogo a jogo";

const nbaSubstitute = z
  .object({
    name: z.string().min(1).max(80),
    position: z.string().min(1).max(40).nullable().optional(),
    stats: nbaStats,
    minutes: nbaMinutes.optional(),
  })
  .refine(nbaAligned, { message: nbaAlignedMessage });

export const nbaPlayer = z
  .object({
    name: z.string().min(1).max(80),
    // Position in Portuguese (Armador, Ala-armador, Ala, Ala-pivô, Pivô).
    position: z.string().min(1).max(40).nullable().optional(),
    stats: nbaStats,
    minutes: nbaMinutes.optional(),
    unavailableReason: z
      .enum(["lesionado", "suspenso", "duvida", "banco"])
      .nullable()
      .optional(),
    // Probable substitute of an unavailable player, with his own
    // last-10 sequences in every market; absent when who steps in
    // could not be identified with confidence — never invented.
    substitute: nbaSubstitute.nullable().optional(),
  })
  .refine(nbaAligned, { message: nbaAlignedMessage });

export const nbaTeam = z.object({
  // Team points per game; null when the source does not publish it.
  pointsPerGame: z.number().min(0).max(200).nullable().optional(),
  players: z.array(nbaPlayer).max(15),
});

export const nbaMatchInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kickoff: z.string().min(1).max(12),
  homeTeam: z.string().min(1).max(60),
  awayTeam: z.string().min(1).max(60),
  note: z.string().max(600).nullable().optional(),
  sourceUrl: z.string().url().max(400).nullable().optional(),
  home: nbaTeam,
  away: nbaTeam,
  // Current-roster names for the name guard, as in football.
  homeRoster: rosterNames,
  awayRoster: rosterNames,
});

export type NbaMatchInput = z.infer<typeof nbaMatchInput>;

export const nbaMatchView = nbaMatchInput.extend({
  id: z.number(),
  note: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  // True only for the prototype's example game served while no real
  // NBA collection has been saved yet.
  example: z.boolean(),
  updatedAt: z.string().nullable(),
});

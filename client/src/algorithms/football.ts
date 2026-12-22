// Camada 2 — algoritmo do FUTEBOL (separação futebol/NBA, ordem do
// usuário via Sophie, 2026-12-17). Extraído mecanicamente de
// App.tsx, sem editar constante nem ordem de avaliação: mercados e
// mercados ocultos por liga, situação/substituto/Banco, confronto
// direto de desarmes, domínio do confronto e ajustes de contexto,
// profundidade defensiva, selo Regular (regularProfile +
// contextBlockReason), destaque de valor (valueProfileFor +
// barreiras, FUNCTION_MATRIX/SECONDARY_BANDS/UNEXPECTED_BANDS,
// valueScoreFor) e a lista aprovada final (approvedInMarket): os 5
// exibidos por time/mercado são os 5 melhores pelo mesmo sistema da
// aba Melhores (2026-12-18, ver isFootballBestStrong /
// compareFootballBest abaixo). A mesma regra de entrada na coleta é o
// ENTRY_RULE_PT em server/src/actions.ts (conteúdo inalterado).
// Nada daqui se aplica à NBA (./nba.ts); do núcleo comum (./core.ts)
// só vêm a formatação de número e as regras de sequência comuns.

import type { api, ApiResponse } from "../api";
import {
  averageOf,
  BEST_MIN_HIT_RATIO,
  MAX_ZEROS_IN_SEQUENCE,
  exceedsMaxZeros,
  fmt1,
  hitsOnLine,
  isAllZeroSequence,
  zerosInSequence,
} from "./core";
import {
  CUP_SAMPLE_LEAGUES,
  EFL_CUP_LEAGUE_NAMES,
  GREEK_LEAGUE_NAMES,
  SHOTS_ONLY_LEAGUE_NAMES,
  SHOTS_ON_TARGET_LEAGUE_NAMES,
  nameKey,
} from "../../../server/src/shared";

type MatchList = ApiResponse<typeof api, "listMatches">;
export type Match = MatchList["matches"][number];

export type TeamLines = Match["home"];
export type PlayerLine = TeamLines["shots"][number];
// The stat tabs. `dispossessed` is deliberately not one of them:
// it only feeds the "Confronto direto" block inside Desarmes.
// `shotsOnTarget` (Chutes a gol) exists only in Süper Lig and
// Coppa Italia (user correction, 2026-12-13: "Chutes pra
// fora também. Inclua chutes a gol" — shots from outside the box
// have no market there either, shots on target take their place);
// every other league keeps the five stats and never shows it.
export type StatKey =
  | "shots"
  | "shotsOnTarget"
  | "shotsOutsideBox"
  | "tackles"
  | "foulsCommitted"
  | "foulsSuffered";

// The market buttons stay short (user request, 2026-12-17: "só
// coloca fora mesmo e quando clica nele, aí sim mostra que é chutes
// de fora da área"): the outside-box button reads just "Fora", and
// the full label appears in the section heading once that market is
// the one on screen (and in the button's accessible name).
export const STATS: { key: StatKey; label: string; short: string }[] = [
  { key: "shots", label: "Chutes", short: "Chutes" },
  { key: "shotsOnTarget", label: "Chutes a gol", short: "Chutes a gol" },
  { key: "shotsOutsideBox", label: "Chutes de fora da área", short: "Fora" },
  { key: "tackles", label: "Desarmes", short: "Desarmes" },
  { key: "foulsCommitted", label: "Faltas cometidas", short: "Cometidas" },
  { key: "foulsSuffered", label: "Faltas sofridas", short: "Sofridas" },
];

// Shots-only leagues hide tackles, fouls committed and fouls suffered.
// Europa League (since 2026-12-10) shows shots and shots from outside
// the box. Süper Lig and Coppa Italia (user order,
// 2026-12-13: "não tem mercado pra faltas sofridas, cometidas e nem
// desarmes. Para esses campeonatos, considere apenas chutes", then
// the correction the same day: "Chutes pra fora também. Inclua
// chutes a gol") show shots and shots ON TARGET — shots from outside
// the box have no market there either and are hidden with the rest.
// EFL Cup (user order, 2026-12-15: "Na efl Cup pode tirar o mercado
// de desarmes e chutes de fora da área") hides tackles and shots
// from outside the box only: it shows shots, fouls committed and
// fouls suffered, and the Confronto direto block — which lives
// inside Desarmes — never applies there. Super League Grécia
// (user orders, 2026-12-18: "Mercado de faltas sofridas e cometidas
// não tem para o campeonato grego, ou seja, pode tirar", then
// "tirar desarmes também", then "Pode tirar chutes de fora do
// grego") hides fouls committed, fouls suffered, tackles and
// shots from outside the box: it shows only shots, and the
// Confronto direto — which lives inside Desarmes —
// never applies there. Stored hidden data
// (outside-box shots, tackles, fouls, dispossessed) in these leagues
// is kept, just not rendered. Every other league keeps all five
// stats, shots from outside the box included, and never shows shots
// on target.
const SHOTS_ONLY_LEAGUES = new Set<string>(SHOTS_ONLY_LEAGUE_NAMES);

const SHOTS_ON_TARGET_LEAGUES = new Set<string>(
  SHOTS_ON_TARGET_LEAGUE_NAMES,
);

// Stored under "EFL Cup"; the aliases cover a row saved under the
// sponsor/Portuguese name, which the label map already displays as
// EFL Cup.
const EFL_CUP_LEAGUES = new Set<string>(EFL_CUP_LEAGUE_NAMES);

// Stored under "Super League Grécia"; the aliases cover a row saved
// under the Portuguese/English name, which the label map already
// displays as Super League Grécia.
const GREEK_LEAGUES = new Set<string>(GREEK_LEAGUE_NAMES);

export function isGreekLeague(league: string): boolean {
  return GREEK_LEAGUES.has(league);
}

export function visibleStats(league: string): typeof STATS {
  if (SHOTS_ON_TARGET_LEAGUES.has(league)) {
    return STATS.filter((s) => s.key === "shots" || s.key === "shotsOnTarget");
  }
  if (SHOTS_ONLY_LEAGUES.has(league)) {
    return STATS.filter((s) => s.key === "shots" || s.key === "shotsOutsideBox");
  }
  if (EFL_CUP_LEAGUES.has(league)) {
    return STATS.filter(
      (s) =>
        s.key === "shots" ||
        s.key === "foulsCommitted" ||
        s.key === "foulsSuffered",
    );
  }
  if (GREEK_LEAGUES.has(league)) {
    return STATS.filter((s) => s.key === "shots");
  }
  return STATS.filter((s) => s.key !== "shotsOnTarget");
}

// A team's lines in one stat. `shotsOnTarget` is optional in the
// payload (rows saved before it existed, and every league that never
// collects it), so a missing list reads as empty.
export function statLines(team: TeamLines, key: StatKey): PlayerLine[] {
  return team[key] ?? [];
}

// Cup adaptation (user approval, 2026-12-13): in Coppa Italia
// and EFL Cup the sample comes from each team's main league
// (Serie A, Premier League; lower-division teams, their own
// league) — the cup-only sample emptied every list, since a team
// plays only 1–3 cup matches and nobody reaches 7 starts there. The
// only interface change is wording that would otherwise be false in
// a cup: the sequence heading and the dominance footnote say "na
// liga" there instead of "no campeonato". No new text elsewhere.
export const CUP_LEAGUES = new Set<string>(Object.keys(CUP_SAMPLE_LEAGUES));

// Distinct unavailable starters in a match (lesionado/suspenso, with or
// without a probable substitute vehicle), across both teams and every
// stat — used for the triage indicator on the home-screen cards. A
// player in dúvida is not unavailable: he stays a candidate, marked.
// Neither is a player on the bench (2026-12-13, "Só marcar banco, sem
// tirar da lista"): he stays in the list, marked "Banco".
export function unavailableCount(m: Match): number {
  const names = new Set<string>();
  for (const team of [m.home, m.away]) {
    // Only the stats this league actually shows count: an unavailable
    // starter hidden with the outside-box/tackles/fouls markets of a
    // shots-only league (Süper Lig, Coppa Italia show
    // Chutes + Chutes a gol; Europa League, Chutes + Chutes fora da
    // área) — or with the tackles/outside-box markets of the EFL Cup
    // (Chutes + Faltas cometidas + Faltas sofridas), or with the
    // tackles/fouls/outside-box markets of the Super League Grécia
    // (Chutes only) — does not raise the card's indicator.
    for (const s of visibleStats(m.league)) {
      for (const p of statLines(team, s.key)) {
        // Zagueiro em mercado de chute não aparece na lista
        // (2026-12-18), então a linha dele ali também não levanta
        // o indicador — nos outros mercados ele conta como sempre.
        if (isCentreBackInShotMarket(s.key, displayPosition(p.position)))
          continue;
        if (
          p.unavailableReason === "lesionado" ||
          p.unavailableReason === "suspenso" ||
          (p.substitute &&
            p.unavailableReason !== "duvida" &&
            p.unavailableReason !== "banco")
        ) {
          names.add(p.name);
        }
      }
    }
  }
  return names.size;
}

// Player positions arrive in Portuguese: the server normalizes them
// at save time and at read time (POSITION_PT in server/src/actions.ts,
// a superset of the client map removed in the 2026-12-21 clean-code
// pass — every saved position was already Portuguese). Placeholders
// ("—", "N/A") render as no position at all.
function displayPosition(position: string | null | undefined): string | null {
  if (!position) return null;
  const trimmed = position.trim();
  if (trimmed === "—" || trimmed === "-" || /^n\/?a$/i.test(trimmed)) return null;
  return position;
}

// "Confronto direto" de desarmes (user request, 2026-12-12): inside
// the Desarmes view, cross each tackler of the team on screen with the
// opponent he will actually face on the SAME side of the pitch — lanes
// are mirrored (my left back faces their right winger, my centre back
// their centre forward, my holding mid their attacking mid), so a pair
// only counts when the lanes mirror and the depths face each other.
// The ceding signal is ONLY the StatsHub "desarmado" (`dispossessed`:
// times dispossessed per game) — the user pointed out that StatsHub
// publishes it, so fouls suffered are NOT used as a stand-in: a match
// whose dispossessed lists have not been pulled yet simply shows no
// block until the backfill/next pull brings them. A pair is only shown
// when the target is dispossessed at least 10% above this match's
// reference (the mean of both teams' top dispossessed lists — no
// league average is claimed); the adjusted expectation is the
// tackler's own tackle average scaled by that excess, capped at +30%
// so one extreme target cannot inflate the number. When no pair
// clears the bar, the block does not render at all.
type Lane = "left" | "center" | "right";

interface PitchSpot {
  lane: Lane;
  // 0 = goalkeeper … 6 = centre forward, from his own team's goal out.
  depth: number;
  // Wing-back ("ala"): nominally a defender, but he owns the whole
  // flank, so his direct duel is the opposing full-back/wing-back —
  // João Mário (lateral esquerdo) against Almqvist (ala direito),
  // 2026-12-13. Without this, defender-vs-wing-back never paired.
  wingback: boolean;
}

function pitchSpot(position: string | null | undefined): PitchSpot | null {
  const pos = displayPosition(position);
  if (!pos) return null;
  const p = pos.toLowerCase();
  const lane: Lane = p.includes("esquerd")
    ? "left"
    : p.includes("direit")
      ? "right"
      : "center";
  let depth: number;
  if (p.includes("goleiro")) depth = 0;
  else if (
    p.includes("zagueiro") ||
    p.includes("lateral") ||
    p.includes("ala") ||
    p.includes("defensor")
  )
    depth = 1;
  else if (p.includes("volante")) depth = 2;
  else if (p.includes("meia central") || p === "meia") depth = 3;
  else if (p.includes("meia")) depth = 4;
  else if (p.includes("ponta") || p.includes("segundo atacante")) depth = 5;
  else if (p.includes("centroavante") || p.includes("atacante")) depth = 6;
  else return null;
  return { lane, depth, wingback: /\bala\b/.test(p) };
}

interface EffectivePlayer {
  name: string;
  position: string | null;
  average: number;
  sequence: number[];
  touchesAverage: number | null;
  // Situação mesclada das linhas dele nesta lista (revisão de
  // 2026-12-18): dúvida/banco em qualquer linha marca o jogador,
  // mesmo se outra linha dele vier limpa — o Confronto direto não
  // forma par com quem está marcado (situação primeiro: quem está
  // no banco não enfrenta o desarmador, e o bloco não tem etiqueta
  // para mostrar a dúvida).
  situation: "duvida" | "banco" | null;
}

// Who actually takes the pitch for each line — situação é a primeira
// camada (user request, 2026-12-12, after 5 voided bets on players who
// never entered): a lesionado/suspenso starter never stands in his own
// line, only his probable substitute does (and only when the substitute
// himself is not lesionado/suspenso); a player in dúvida stands himself,
// and so does a player on the bench (2026-12-13: only marked "Banco",
// never removed from the list).
// Duplicates (the substitute also holding his own ranking line)
// collapse to one.
function effectivePlayers(lines: PlayerLine[]): EffectivePlayer[] {
  // Situação mesclada de todas as linhas (e substitutos embutidos)
  // desta lista antes de deduplicar: lesão/suspensão em qualquer
  // linha tira o jogador do cruzamento, dúvida/banco marca —
  // linha limpa duplicada não ressuscita ninguém (revisão de
  // 2026-12-18, mesmo princípio da lista aprovada).
  const outNames = new Set<string>();
  const markedByName = new Map<string, "duvida" | "banco">();
  const noteSituation = (p: {
    name: string;
    unavailableReason?: string | null;
  }) => {
    const key = nameKey(p.name);
    if (
      p.unavailableReason === "lesionado" ||
      p.unavailableReason === "suspenso"
    ) {
      outNames.add(key);
    } else if (
      p.unavailableReason === "duvida" ||
      p.unavailableReason === "banco"
    ) {
      if (!markedByName.has(key)) markedByName.set(key, p.unavailableReason);
    }
  };
  for (const line of lines) {
    noteSituation(line);
    if (line.substitute) noteSituation(line.substitute);
  }
  const byKey = new Map<string, EffectivePlayer>();
  const out: EffectivePlayer[] = [];
  for (const line of lines) {
    const starterOut =
      line.unavailableReason === "lesionado" ||
      line.unavailableReason === "suspenso" ||
      (line.substitute != null &&
        line.unavailableReason !== "duvida" &&
        line.unavailableReason !== "banco");
    const eff = starterOut ? line.substitute : line;
    if (!eff) continue;
    if (
      eff.unavailableReason === "lesionado" ||
      eff.unavailableReason === "suspenso"
    ) {
      continue;
    }
    // Completamente zerado não aparece (ordem do usuário,
    // 2026-12-18): nem como desarmador nem como alvo do Confronto
    // direto, mesmo com o alvo cedendo muito.
    if (isAllZeroSequence(eff.sequence)) continue;
    const key = nameKey(eff.name);
    if (outNames.has(key)) continue;
    if (byKey.has(key)) continue;
    const player: EffectivePlayer = {
      name: eff.name,
      position: displayPosition(eff.position),
      average: eff.average,
      sequence: eff.sequence,
      touchesAverage: eff.touchesAverage ?? null,
      situation: markedByName.get(key) ?? null,
    };
    byKey.set(key, player);
    out.push(player);
  }
  return out;
}

interface TackleMatchup {
  tackler: EffectivePlayer;
  target: EffectivePlayer;
  // How much the target cedes above the reference, as a percentage,
  // after the +30% cap that also scales the expectation.
  boostPct: number;
  expected: number;
}

export interface Confronto {
  pairs: TackleMatchup[];
  reference: number;
}

// Which opponent depths a tackler at each depth actually faces
// position-against-position: a defender (1) meets wingers/forwards
// (5–6), a holding mid (2) attacking mids and wingers (4–5), a central
// mid (3) his opposite number (3–4), an attacking mid (4) holding and
// central mids (2–3), a winger (5) defenders and holding mids (1–2),
// a centre forward (6) centre backs (1).
const FACING_DEPTHS: Record<number, number[]> = {
  1: [5, 6],
  2: [4, 5],
  3: [3, 4],
  4: [2, 3],
  5: [1, 2],
  6: [1],
};

function tackleMatchupCandidates(
  match: Match,
  team: "home" | "away",
): { candidates: TackleMatchup[]; reference: number } {
  const opponent = team === "home" ? "away" : "home";
  // Only the real "desarmado" data feeds the crossing (user request,
  // 2026-12-12): without both teams' dispossessed lists there is no
  // pair to show — never a fouls-suffered substitute.
  const homeCeding = match.home.dispossessed ?? [];
  const awayCeding = match.away.dispossessed ?? [];
  if (homeCeding.length === 0 || awayCeding.length === 0) {
    return { candidates: [], reference: 0 };
  }
  // Referência só de quem está disponível (revisão de 2026-12-18):
  // alvo em dúvida/no banco não entra nem na média de referência
  // nem forma par, como o desarmador marcado abaixo.
  const referencePool = [
    ...effectivePlayers(homeCeding),
    ...effectivePlayers(awayCeding),
  ].filter((p) => p.sequence.length >= 3 && p.situation === null);
  const reference = averageOf(referencePool.map((p) => p.average));
  if (reference <= 0) return { candidates: [], reference };

  // Máximo de 3 zeros também no bloco (ordem do usuário,
  // 2026-12-18): a sequência do desarmador e a do alvo (desarmado)
  // aparecem no Confronto direto, então par com mais de 3 zeros
  // de qualquer lado não se forma — nem na tela nem no boost que
  // alimenta selo/ordem, para tela e cálculo não divergirem. O
  // desarmador aprovado já passava pela regra dos zeros; o alvo
  // era o vazamento (média alta por explosão, 4-5 zeros).
  // Situação primeiro também no bloco (revisão de 2026-12-18):
  // desarmador ou alvo em dúvida/no banco não forma par — na
  // revisão eram 3 pares exibidos com desarmador em dúvida e
  // nenhuma marca no bloco. Quem está no banco não enfrenta
  // ninguém como titular, e a dúvida continua marcada na lista
  // principal, sem selo/destaque/boost de confronto.
  const tacklers = effectivePlayers(match[team].tackles).filter(
    (p) =>
      p.sequence.length >= 3 &&
      !exceedsMaxZeros(p.sequence) &&
      p.situation === null,
  );
  const targets = effectivePlayers(opponent === "home" ? homeCeding : awayCeding).filter(
    (p) =>
      p.sequence.length >= 3 &&
      !exceedsMaxZeros(p.sequence) &&
      p.situation === null,
  );
  const candidates: TackleMatchup[] = [];
  for (const tackler of tacklers) {
    const spot = pitchSpot(tackler.position);
    if (!spot || spot.depth === 0) continue;
    for (const target of targets) {
      const targetSpot = pitchSpot(target.position);
      if (!targetSpot || targetSpot.depth === 0) continue;
      const mirrored =
        (spot.lane === "left" && targetSpot.lane === "right") ||
        (spot.lane === "right" && targetSpot.lane === "left") ||
        (spot.lane === "center" && targetSpot.lane === "center");
      if (!mirrored) continue;
      // Depths must face each other position-against-position (see
      // FACING_DEPTHS): a left back's duel is the right winger, not
      // whoever happens to cede the most elsewhere on the pitch.
      const wideDuel =
        spot.depth === 1 &&
        targetSpot.depth === 1 &&
        spot.lane !== "center" &&
        (spot.wingback || targetSpot.wingback);
      if (
        !wideDuel &&
        !(FACING_DEPTHS[spot.depth] ?? []).includes(targetSpot.depth)
      ) {
        continue;
      }
      const factor = target.average / reference;
      if (factor < 1.1) continue;
      const capped = Math.min(factor, 1.3);
      candidates.push({
        tackler,
        target,
        boostPct: Math.round((capped - 1) * 100),
        expected: tackler.average * capped,
      });
    }
  }
  return { candidates, reference };
}

// Every clear direct matchup's boost by tackler (2026-12-13, the
// João Mário case): confronto direto is now also an ENTRY layer, so
// a tackler saved beyond the top 5 by average can be rescued by the
// opponent he faces even when that same target is already paired
// with another tackler in the block below. This map feeds only that
// rescue selection; the seal, highlight and ordering keep reading
// the unique pairs from tackleConfronto, exactly as before.
export function tackleConfrontoBoosts(
  match: Match,
  team: "home" | "away",
): Map<string, number> {
  const { candidates } = tackleMatchupCandidates(match, team);
  const boosts = new Map<string, number>();
  for (const candidate of candidates) {
    const key = nameKey(candidate.tackler.name);
    boosts.set(key, Math.max(boosts.get(key) ?? 0, candidate.boostPct));
  }
  return boosts;
}

export function tackleConfronto(match: Match, team: "home" | "away"): Confronto {
  const { candidates, reference } = tackleMatchupCandidates(match, team);
  // Best expectation first; each tackler and each target appears once,
  // so the same winger is not "the target" of three different players.
  candidates.sort((a, b) => b.expected - a.expected);
  const usedTacklers = new Set<string>();
  const usedTargets = new Set<string>();
  const pairs: TackleMatchup[] = [];
  for (const c of candidates) {
    const tKey = nameKey(c.tackler.name);
    const xKey = nameKey(c.target.name);
    if (usedTacklers.has(tKey) || usedTargets.has(xKey)) continue;
    usedTacklers.add(tKey);
    usedTargets.add(xKey);
    pairs.push(c);
    if (pairs.length >= 3) break;
  }
  return { pairs, reference };
}

// "Domínio do confronto" (user request, 2026-12-12): who tends to have
// the ball and play in the opponent's half, from each team's context
// in this competition (average possession, shots per game, shots
// conceded per game). Two signals, averaged: the possession share
// (each team's average possession against the other's) and the
// expected-shots share — a team's expected shots are the mean of what
// it shoots and what the opponent concedes, so a strong attack facing
// a leaky defence pushes the share its way. The result is the home
// team's dominance share (0–1); 0.5 is a balanced match. When a
// signal's numbers are missing it simply does not vote; with no
// signal at all there is no share and no adjustment (never
// estimated). The context also carries each team's fouls committed
// and suffered per game in this competition (added 2026-12-12, from
// the reds analysis): they do not vote in the share — they are shown
// in the block and crossed into the Regular seal's context filter —
// so a match whose source published only the foul averages still
// shows them, with a null share and no adjustment.
export interface Dominance {
  homeShare: number | null;
  home: NonNullable<TeamLines["context"]>;
  away: NonNullable<TeamLines["context"]>;
}

export function dominanceOf(match: Match): Dominance | null {
  const home = match.home.context ?? null;
  const away = match.away.context ?? null;
  if (!home || !away) return null;
  const shares: number[] = [];
  if (
    home.possessionPct != null &&
    away.possessionPct != null &&
    home.possessionPct + away.possessionPct > 0
  ) {
    shares.push(home.possessionPct / (home.possessionPct + away.possessionPct));
  }
  if (
    home.shotsForPerGame != null &&
    home.shotsAgainstPerGame != null &&
    away.shotsForPerGame != null &&
    away.shotsAgainstPerGame != null
  ) {
    const expectedHome = (home.shotsForPerGame + away.shotsAgainstPerGame) / 2;
    const expectedAway = (away.shotsForPerGame + home.shotsAgainstPerGame) / 2;
    if (expectedHome + expectedAway > 0) {
      shares.push(expectedHome / (expectedHome + expectedAway));
    }
  }
  const hasFoulAverages =
    home.foulsCommittedPerGame != null ||
    home.foulsSufferedPerGame != null ||
    away.foulsCommittedPerGame != null ||
    away.foulsSufferedPerGame != null;
  if (shares.length === 0 && !hasFoulAverages) return null;
  const homeShare = shares.length > 0 ? averageOf(shares) : null;
  return { homeShare, home, away };
}

// The context adjustment for one player (user request, 2026-12-12):
// the same dominance, signed by market. The dominated team spends the
// match without the ball, defending — its tackles and fouls committed
// rise in expectation. The dominant team spends it attacking — its
// shots, shots on target, shots from outside the box and fouls
// suffered rise. The
// other side of each market falls by the same logic, which is where
// the risk/reward hides: the weak team's numbers are priced off the
// raw average, without this context. Capped at ±30% (context pushes
// the expectation, it does not double it) and hidden below ±3%, where
// it is noise. Returns null when there is nothing worth showing.
// The raw adjustment, before the ±3% display threshold: null only
// when the match has no dominance data at all. The context filter
// below reads this version, so a small negative adjustment in
// Desarmes still counts as negative even when no chip is shown, and
// a match without dominance is never barred by an adjustment that
// does not exist.
export function rawContextAdjustmentPct(
  dominance: Dominance | null,
  team: "home" | "away",
  stat: StatKey,
): number | null {
  if (!dominance || dominance.homeShare === null) return null;
  // +1 when this team tends to dominate, -1 when it tends to be
  // dominated, scaled by how lopsided the share is.
  const strength = (team === "home" ? 1 : -1) * (dominance.homeShare - 0.5) * 2;
  const attackingMarket =
    stat === "shots" ||
    stat === "shotsOnTarget" ||
    stat === "shotsOutsideBox" ||
    stat === "foulsSuffered";
  const signed = (attackingMarket ? strength : -strength) * 75;
  return Math.max(-30, Math.min(30, Math.round(signed)));
}

export function contextAdjustmentPct(
  dominance: Dominance | null,
  team: "home" | "away",
  stat: StatKey,
): number | null {
  const pct = rawContextAdjustmentPct(dominance, team, stat);
  return pct !== null && Math.abs(pct) >= 3 ? pct : null;
}

// Formação / profundidade defensiva (user approval, 2026-12-13, after
// Deportivo 1x1 Athletic: M. Loureiro, zagueiro central de linha de
// três, estava destacado em desarmes e fez 1; L. Amatucci, interior
// esquerdo, fez 3 — posse 29x71, cruzamentos 2x37). The user's rule,
// in his words: "se um time mais forte enfrenta o mais fraco, a
// tendência é que gere desarmes antes de chegar no zagueiro lá no
// fundo, ou seja, quem tá mais adiantado tem chances de desarmar".
// The team dominance adjustment above treated every defender alike,
// so the protected central centre-back received the same +8% as the
// interior in front of him — but the ball rarely reaches him on the
// ground: with a zagueiro on each side, the pivô in front and the
// alas closing, what arrives is the cross (corte e duelo aéreo, não
// desarme). This layer reads the collected formation (team
// `formation`, e.g. "5-3-2") and the player's role inside it
// (`formationRole`: zagueiro central de linha de três vs zagueiro
// lateral da linha vs zagueiro de linha de quatro; interior
// esquerdo/direito; ala vs lateral) and redistributes silently — no
// new interface text, no internal language or odd on screen:
// - in Desarmes/Faltas cometidas under a clear technical difference
//   (raw adjustment at least +8%: this team tends to be dominated),
//   the
//   positive adjustment goes in full to the advanced containment
//   (volantes, meias centrais/interiores, alas e laterais) and does
//   not rise for the protected central of a back three (factor 0),
//   rising far less for the other centre-backs (side centre-back of
//   the three, centre-back of a back four — factor 1/4);
// - in a clear-dominance match (raw adjustment at least +8%, the
//   Loureiro screen value), the silent ordering lifts the advanced
//   containment above the central centre-back even at a similar
//   average (depthOrderScore, inside valueScoreFor);
// - the protected central of a back three does not take the yellow
//   highlight in Desarmes on the unexpected crossing alone under
//   that same clear dominance against — he needs stronger proof: a
//   clear Confronto direto target on his side (boost at least +15%,
//   the ball demonstrably reaches him) or exceptional frequency on
//   the value line (8 de 10 or more).
// Without a collected formation (and no explicit back-three/back-four
// role), the depth is null and every behaviour is exactly as before:
// matches already saved without formation stay as they are until a
// new pull, and nothing is ever inferred from the position alone.
// User refinement, same day — the final form of this layer, above
// the first summary: the reading happens in the existing ~1h
// official-lineup window, with starters and bench confirmed
// (`lineupCheckedAt` stamped by saveLineupData, which also confirms
// the formation and each role). Before that confirmation the layer
// does not act, however probable the formation looks. And the
// parelho case is explicit: a balanced match (raw adjustment under
// +8% in the defensive market) carries NO depth penalty at all —
// the deep centre-back keeps his normal chance to tackle, with
// highlight and ordering exactly as today. Only a clear technical
// difference (one team dominates, read from the saved context:
// possession, shots, shots conceded, the dominance reading)
// prioritizes the dominated team's advanced players — laterais,
// alas e às vezes pontas, além de volantes/interiores — in Desarmes
// and Faltas cometidas, while the central centre-back, above all
// the central of a back three, loses priority and takes no
// highlight on the unexpected crossing alone in that scenario.
export type DefensiveDepth =
  | "adiantado"
  | "zagueiroCentralProtegido"
  | "zagueiroCentral";

function normalizedRoleText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function defensiveDepthOf({
  position,
  formationRole,
  formation,
}: {
  position: string | null;
  formationRole: string | null | undefined;
  formation: string | null | undefined;
}): DefensiveDepth | null {
  const pos = normalizedRoleText(displayPosition(position));
  const role = normalizedRoleText(formationRole);
  const backLine = formation
    ? Number(formation.trim().split("-")[0])
    : Number.NaN;
  const threeBack =
    backLine === 3 ||
    backLine === 5 ||
    role.includes("linha de tres") ||
    role.includes("linha de 3");
  const fourBack =
    backLine === 4 || role.includes("linha de quatro") || role.includes("linha de 4");
  // The gate: no formation collected and no explicit back-line role
  // means no depth reading at all — current behaviour, untouched.
  if (!threeBack && !fourBack && !formation) return null;
  const isCentreBack = pos.includes("zagueiro") || role.includes("zagueiro");
  if (isCentreBack) {
    const sided =
      role.includes("zagueiro lateral") ||
      pos.includes("esquerd") ||
      pos.includes("direit") ||
      role.includes("esquerd") ||
      role.includes("direit");
    // The protected one: the middle of a back three, a zagueiro on
    // each side of him. A sided centre-back of the three steps out
    // into coverage and does meet the ball; a back-four centre-back
    // is exposed on his side. Both are "zagueiroCentral" here.
    if (threeBack && !sided) return "zagueiroCentralProtegido";
    return "zagueiroCentral";
  }
  const advancedContainment =
    pos.includes("volante") ||
    role.includes("volante") ||
    role.includes("interior") ||
    pos.includes("meia central") ||
    pos === "meia" ||
    (pos.startsWith("meia ") &&
      !pos.includes("ofensivo") &&
      !pos.includes("criativo")) ||
    /\bala\b/.test(pos) ||
    /\bala\b/.test(role) ||
    pos.includes("lateral") ||
    role.includes("lateral") ||
    // Às vezes pontas (user refinement, 2026-12-13): the winger of
    // the dominated team presses and tracks back on his flank, so
    // his tackles/fouls also happen before the ball reaches the
    // deep centre-back.
    pos.includes("ponta") ||
    role.includes("ponta");
  return advancedContainment ? "adiantado" : null;
}

// The per-player raw adjustment: the team adjustment, redistributed
// by defensive depth in the two defensive markets under a
// dominance-against script (raw positive). Every other market, a
// dominance-for script (raw negative), an unknown depth and a match
// without formation keep the team adjustment exactly as before.
export function playerRawAdjustmentPct({
  stat,
  depth,
  rawAdjustmentPct,
}: {
  stat: StatKey;
  depth: DefensiveDepth | null;
  rawAdjustmentPct: number | null;
}): number | null {
  if (rawAdjustmentPct === null) return null;
  // Jogo parelho (user refinement, 2026-12-13): a balanced match
  // carries NO depth penalty at all — the deep centre-back keeps
  // his normal chance to tackle, adjustment, highlight and ordering
  // exactly as today. The redistribution only acts under a clear
  // technical difference, raw adjustment at least +8% in this
  // defensive market (the Loureiro screen value), the same bar as
  // the ordering and the highlight below.
  if (depth === null || rawAdjustmentPct < 8) return rawAdjustmentPct;
  if (stat !== "tackles" && stat !== "foulsCommitted") {
    return rawAdjustmentPct;
  }
  if (depth === "zagueiroCentralProtegido") return 0;
  if (depth === "zagueiroCentral") return Math.round(rawAdjustmentPct / 4);
  return rawAdjustmentPct;
}

// Silent ordering by defensive depth (2026-12-13): in a
// clear-dominance match — raw adjustment at least +8% in this
// defensive market, the value on Loureiro's screen — the advanced
// containment of the dominated team rises above the central
// centre-back even at a similar average. The protected central
// sinks below a non-highlighted interior/ala/lateral; a highlighted
// centre-back in Faltas cometidas (the unexpected crossing there is
// not barred) still stays above, as his price is the point. Below
// +8% the script is not clear enough to reorder anyone.
export function depthOrderScore({
  stat,
  depth,
  rawAdjustmentPct,
}: {
  stat: StatKey;
  depth: DefensiveDepth | null;
  rawAdjustmentPct: number | null;
}): number {
  if (depth === null || rawAdjustmentPct === null) return 0;
  if (stat !== "tackles" && stat !== "foulsCommitted") return 0;
  if (rawAdjustmentPct < 8) return 0;
  // The weights have to beat the value profile itself: Loureiro's
  // non-highlighted profile still scored 69 against Amatucci's
  // expected-function baseline (sunk further by his high mean), so
  // a timid nudge would leave the protected central on top — the
  // exact reading this layer exists to correct.
  if (depth === "adiantado") return 40;
  if (depth === "zagueiroCentralProtegido") return -60;
  return -25;
}

// The yellow-highlight bar for the protected central (2026-12-13):
// in Desarmes under clear dominance against (raw adjustment at
// least +8%), the central centre-back of a back three does not
// highlight on the unexpected crossing alone — the tackles happen
// in front of him, and what reaches him is the cross. Stronger
// proof releases him: a clear Confronto direto target on his side
// (boost at least +15% — the opponent demonstrably loses the ball
// where he stands) or exceptional frequency on the value line
// (8 de 10 or more). Loureiro (6 de 10, no clear target) loses the
// highlight; Amatucci's market is read on the advanced containment.
export function highlightBarredByDepth({
  stat,
  depth,
  rawAdjustmentPct,
  confrontoBoostPct,
  valueHits,
  valueGames,
}: {
  stat: StatKey;
  depth: DefensiveDepth | null;
  rawAdjustmentPct: number | null;
  confrontoBoostPct: number | null;
  valueHits: number;
  valueGames: number;
}): boolean {
  if (stat !== "tackles") return false;
  if (depth !== "zagueiroCentralProtegido") return false;
  if (rawAdjustmentPct === null || rawAdjustmentPct < 8) return false;
  if (confrontoBoostPct !== null && confrontoBoostPct >= 15) return false;
  if (valueGames > 0 && valueHits / valueGames >= 0.8) return false;
  return true;
}

// "Regular" (user request, 2026-12-12): the ONE seal that stays. The
// user cut the site down to what really matters — the player who is
// constant over his last 10 games and may still carry value. A player
// with a very high average (4/4/3/2/1/4/5/6) has the 0.5/1.5/2.5
// lines crushed by the book: the line climbs and the odd shrinks. The
// value hides in the grounded profile whose mean sits right next to a
// standard line, yet he clears that line again and again, regularly,
// without explosions. The seal does NOT claim the odd is mispriced —
// the site cannot see the book's odd — it only marks the player worth
// checking against it.
//
// A line (0.5, 1.5 or 2.5) qualifies when, over at least 7 games:
// - he cleared the line in at least 70% of them — "7 de 10 para
//   cima" (user rule, 2026-12-12; a shorter sequence needs the same
//   70%, e.g. 6 de 8);
// - at most 3 zeros in total and NEVER 3 zeros in a row anywhere in
//   the sequence — the user's final correction the same day
//   ("corta só com 3 zeros seguidos"; a sequence starting
//   0,1,2,2,3 is fine, one starting 0,0,0 is out). An isolated
//   recent zero does not cut; 4 zeros or more never earns the seal;
// - the mean (pushed by this match's context adjustment when there is
//   one, so a grounded tackler on the dominated team rises and a
//   grounded shooter on it falls) sits between line-0.35 and
//   line+0.65 — near the line, never far above it, and never above
//   2.7 overall, where the book has already moved the line up;
// - no game explodes past line+2.5, and the spread stays regular
//   (coefficient of variation up to 0.9) — a clock, not a lottery
//   ticket;
// - he cleared it at least twice in the 5 most recent games, so the
//   profile is current, not a memory.
// When more than one line qualifies, the best-scoring one shows
// (frequency near 85%, mean near line+0.25, regularity, few zeros,
// positive context); there is no extra score floor — meeting the
// criteria above is what earns the seal. The mean is computed from
// the sequence itself, so the frequency and the mean always describe
// the same games the user sees in the boxes.
//
// Prioridade de linha (user orders, 2026-12-17: "dar prioridade
// para jogadores que tenham a linha 0,5 e 1,5, acima disso as odds
// vão ser todas baixas"; 2026-12-18: "na maioria das linhas 0.5 a
// odd tá baixa, nem compensa — prioriza 1,5 e rebaixa 0,5"): the
// seal itself still reads the 0,5 and 1,5 lines, and the 2,5 line
// only seals on exceptional frequency — 9 clearances or more, the
// same "frequência excepcional" that releases the context
// barriers below. What changed on 2026-12-18 is where each line
// stands: the 1,5 is the main line in the Melhores and in the
// lists, a 0,5 seal only counts as strong there when the function
// is unexpected with proof in the sequence (the seal stays on the
// row either way), and the exceptional 2,5 is demoted below both
// (isFootballBestStrong / compareFootballBest). The
// Mussolini/Doekhi lesson (a 1,5 in an unexpected function above
// a 0,5 almost expected) stands and now decides the tier.
export interface Regular {
  line: number;
  hits: number;
  games: number;
}

function regularProfile(sequence: number[], adjustmentPct: number | null): Regular | null {
  const games = sequence.length;
  if (games < 7) return null;
  const mean = averageOf(sequence);
  const adjustedMean =
    adjustmentPct !== null ? mean * (1 + adjustmentPct / 100) : mean;
  if (adjustedMean > 2.7) return null;
  const zeros = sequence.filter((v) => v === 0).length;
  if (zeros > 3) return null;
  // Corta só com 3 zeros seguidos (user correction, 2026-12-12):
  // an isolated recent zero (0,1,2,2,3…) is fine; three zeros in a
  // row anywhere in the sequence (0,0,0…) cuts the player.
  if (hasThreeConsecutiveZeros(sequence)) return null;
  const max = Math.max(...sequence);
  const sd = Math.sqrt(
    sequence.reduce((sum, v) => sum + (v - mean) ** 2, 0) / games,
  );
  const cv = mean > 0 ? sd / mean : Number.POSITIVE_INFINITY;
  if (cv > 0.9) return null;
  let best: (Regular & { score: number }) | null = null;
  for (const line of [0.5, 1.5, 2.5]) {
    if (adjustedMean < line - 0.35 || adjustedMean > line + 0.65) continue;
    if (max > line + 2.5) continue;
    const hits = hitsOnLine(sequence, line);
    const frequency = hits / games;
    if (frequency < 0.7) continue;
    // Linha 2,5 só excepcional (2026-12-17): above 1,5 the odd is
    // already low, so the plain 7-de-10 constancy no longer seals
    // there — only exceptional frequency (9 clearances or more)
    // does, and the score penalty below keeps a qualifying 0,5/1,5
    // line ahead of it whenever both stand.
    if (line === 2.5 && hits < 9) continue;
    const recentHits = hitsOnLine(sequence.slice(0, 5), line);
    if (recentHits < 2) continue;
    const score =
      100 -
      Math.abs(frequency - 0.85) * 100 -
      Math.abs(adjustedMean - (line + 0.25)) * 20 -
      cv * 14 -
      (zeros / games) * 16 -
      (line === 2.5 ? 50 : 0) +
      (adjustmentPct !== null
        ? Math.max(-10, Math.min(15, adjustmentPct)) * 0.4
        : 0);
    if (!best || score > best.score) best = { line, hits, games, score };
  }
  return best ? { line: best.line, hits: best.hits, games: best.games } : null;
}

// Camada da odd (user rule, 2026-12-12): "1,80 é a odd mínima que
// aceito", nas linhas 0,5 e 1,5. The Zaccagni case proved the hole:
// Regular linha 1,5 at 7 de 10, but the book priced 0,5 at 1,07 and
// 1,5 at 1,37 — constancy everybody sees is already priced in, below
// break-even. The 1,80 floor works silently inside the ordering
// only (see valueScoreFor): the top of the list is the secondary
// or unexpected function with a moderate mean glued to the line,
// whose price tends to clear the floor; the diferenciado and the
// very high mean sink. Nothing about odd is shown on screen and
// there is no odd input (user request, 2026-12-12: "Tira também
// esse negócio de odd de casa") — the site cannot see the book's
// odd and never invents one.

// Filtro de contexto v1 (user request, 2026-12-12, from the analysis
// of that day's 13 reds): the "Regular" seal now requires BOTH the
// grounded sequence above AND a context that fits the market. The
// list itself shows ONLY who passes the user's entry rule ("se
// cumprir a regra entra, senão nem vem" — situação, function matrix
// and zeros, see approvedInMarket); a
// player barred here keeps his row but loses the seal and shows the
// short "Contexto contra" reason. No new highlight seal is created
// — Regular stays the only one.
//
// Only data the site already has is used: the Portuguese position,
// the sequence frequency (through the Regular profile), the raw
// dominance adjustment when the match has one, the favourable
// Confronto direto pair in Desarmes when already calculated, and —
// since later the same day, when the team foul averages entered the
// context — each team's fouls committed/suffered per game in this
// competition. The foul trap was the day's clearest lesson: three
// reds fell because the opponent barely fouled (Elversberg and Betis
// committed 6 fouls in the match; Augsburg averaged 9.3 committed
// per game, the Bundesliga's lowest). So, only when the number
// exists: a fouls-suffered seal is barred when the opponent commits
// under 10 fouls per game, and a fouls-committed seal when the
// player's own team does — the reason carries the number, and when
// the pair is weak on both sides (the other team also suffers under
// 10 per game) it cites both, briefly. Exceptional frequency
// releases this barrier too, like the others. The site still does
// not collect probable minutes, so that trap is NOT checked here and
// nothing pretends otherwise. Without dominance data, only the
// function/frequency filters (and the foul averages, when present)
// apply. An unknown or missing position never bars by function.
// Tackles never release fouls committed (a clean tackle is not a
// foul — the Scally lesson): each market is judged on its own
// sequence only.
//
// "Frequência excepcional" = 9 clearances or more in the sequence
// (9 de 10 para cima), above the seal's own 7-de-10 floor.

// Each team's foul averages in this competition, from the context,
// for the team on screen and its opponent. Null = not collected yet
// (or the source does not publish it): the foul filter then simply
// does not bar anyone.
export interface TeamFoulRates {
  ownCommitted: number | null;
  ownSuffered: number | null;
  opponentCommitted: number | null;
  opponentSuffered: number | null;
}

function contextBlockReason({
  stat,
  position,
  regular,
  strongProof,
  rawAdjustmentPct,
  confrontoFavourable,
  foulRates,
  refereeYellowPerGame,
}: {
  stat: StatKey;
  position: string | null;
  regular: Regular;
  // Cruzamento inesperado (2026-12-12): strong proof in the
  // sequence — the 0,5 line cleared in 8 de 10 or more — releases
  // the function barriers below, in every market: ponta/atacante
  // who tackles, ala/lateral who shoots, zagueiro who suffers
  // fouls, volante shooting from outside, atacante who fouls. The
  // unexpected function without that proof never reaches here (the
  // matrix keeps him out of the list); with it, he is the target,
  // not a context trap. A goleiro stays barred regardless.
  strongProof: boolean;
  // Null when the match has no dominance data: no adjustment bar.
  rawAdjustmentPct: number | null;
  // Desarmes only: this player already has a clear Confronto direto
  // pair calculated for the team on screen.
  confrontoFavourable: boolean;
  foulRates: TeamFoulRates;
  // The appointed referee's yellow cards per game (the strictness
  // proxy — no fouls-per-game average exists for him on StatsHub).
  // Null when no referee is appointed yet or the average is unknown:
  // the referee layer then simply does not act.
  refereeYellowPerGame: number | null;
}): string | null {
  const exceptional = regular.hits >= 9;
  // Referee layer (user request, 2026-12-12), fouls markets only: a
  // lenient referee (under 3,0 yellows per game — he lets the game
  // flow, so fouls dry up) bars the player unless the frequency is
  // exceptional (9 de 10 or more); a strict referee (over 4,5
  // yellows per game — he whistles everything) releases the
  // dominance and team-fouls barriers when the frequency is 8 de 10
  // or more, because his whistle supplies the fouls those barriers
  // doubt. The function barriers are NOT released by the referee.
  const refereeLenient =
    refereeYellowPerGame !== null && refereeYellowPerGame < 3 && !exceptional;
  const refereeStrictRelease =
    refereeYellowPerGame !== null &&
    refereeYellowPerGame > 4.5 &&
    regular.hits >= 8;
  // Positions arrive in Portuguese but varied ("Zagueiro esquerdo",
  // "Meia ofensivo direito", "Ala esquerdo"…): match by term,
  // accent-insensitively, and treat anything unrecognised as unknown.
  const pos = (position ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  const isGoalkeeper = pos.includes("goleiro");
  const isCentreBack = pos.includes("zagueiro");
  const isFullBack = pos.includes("lateral") || /\bala\b/.test(pos);
  const isHoldingMid = pos.includes("volante") || pos.includes("defensivo");
  const isAttackingMid =
    pos.includes("meia ofensivo") || pos.includes("meia criativo");
  const isWinger = pos.includes("ponta");
  const isForward = pos.includes("atacante") || pos.includes("centroavante");
  const stronglyAgainst =
    rawAdjustmentPct !== null && rawAdjustmentPct <= -15 && !exceptional;

  if (
    stat === "shots" ||
    stat === "shotsOnTarget" ||
    stat === "shotsOutsideBox"
  ) {
    if (isGoalkeeper) return "função não combina com o mercado";
    if ((isCentreBack || isFullBack || isHoldingMid) && !strongProof)
      return "função não combina com o mercado";
    if (stronglyAgainst)
      return stat === "shots"
        ? "time dominado para chutes"
        : stat === "shotsOnTarget"
          ? "time dominado para chutes a gol"
          : "time dominado para chutes de fora da área";
    return null;
  }
  if (stat === "foulsSuffered") {
    if (isGoalkeeper) return "função não combina com o mercado";
    if ((isCentreBack || isFullBack || isHoldingMid) && !strongProof)
      return "função não combina com o mercado";
    if (refereeLenient)
      return `árbitro leniente (${fmt1(refereeYellowPerGame ?? 0)} amarelos/jogo)`;
    // The Castaneda/Salinas lesson: fouls suffered only exist if the
    // opponent actually fouls. Under 10 committed per game bars the
    // seal (exceptional frequency releases); when his own team also
    // suffers under 10 per game, the pair is weak on both sides and
    // the reason cites both numbers.
    if (
      foulRates.opponentCommitted !== null &&
      foulRates.opponentCommitted < 10 &&
      !exceptional &&
      !refereeStrictRelease
    ) {
      const base = `adversário comete ${fmt1(foulRates.opponentCommitted)} faltas/jogo`;
      return foulRates.ownSuffered !== null && foulRates.ownSuffered < 10
        ? `${base} e time sofre ${fmt1(foulRates.ownSuffered)}/jogo`
        : base;
    }
    if (stronglyAgainst && !refereeStrictRelease)
      return "time dominado para faltas sofridas";
    return null;
  }
  if (stat === "tackles") {
    // The Neuhaus lesson: a creative/attacking player on a dominated
    // team still does not tackle — the context looking right does
    // not fix the function. Unless the sequence itself proves the
    // crossing (8 de 10 or more): then he is the cruzamento
    // inesperado the user hunts, not the trap.
    if ((isForward || isWinger || isAttackingMid) && !strongProof)
      return "função não combina com o mercado";
    if (
      rawAdjustmentPct !== null &&
      rawAdjustmentPct < 0 &&
      !exceptional &&
      !confrontoFavourable
    )
      return "time dominante, tende a defender pouco";
    return null;
  }
  // Faltas cometidas: the Querfeld lesson (centre back in a low
  // block cuts and intercepts; the full-back and the holding mid are
  // the ones who foul) and the Marino lesson (a forward on a team
  // with the ball barely defends). Both only pass with strong proof
  // in the sequence — the cruzamento inesperado release.
  if ((isCentreBack || isForward) && !strongProof)
    return "função não combina com o mercado";
  if (refereeLenient)
    return `árbitro leniente (${fmt1(refereeYellowPerGame ?? 0)} amarelos/jogo)`;
  // The Fellhauer lesson: a weak but disciplined team does not foul
  // just because it defends — Augsburg committed the Bundesliga's
  // fewest fouls (9.3 per game) and the fouls-committed line died
  // there. Under 10 committed per game by his own team bars the seal
  // (exceptional frequency releases); when the opponent also suffers
  // under 10 per game, the reason cites both numbers.
  if (
    foulRates.ownCommitted !== null &&
    foulRates.ownCommitted < 10 &&
    !exceptional &&
    !refereeStrictRelease
  ) {
    const base = `time comete ${fmt1(foulRates.ownCommitted)} faltas/jogo`;
    return foulRates.opponentSuffered !== null &&
      foulRates.opponentSuffered < 10
      ? `${base} e adversário sofre ${fmt1(foulRates.opponentSuffered)}/jogo`
      : base;
  }
  if (stronglyAgainst && !refereeStrictRelease)
    return "time dominante, tende a defender pouco";
  return null;
}

// Só quem passa na regra (user decision, 2026-12-12): each market/team
// list shows ONLY the players who pass the user's entry rule — the
// zeros rule he stated ("até 3 zeros é aceitável, mais que isso
// descarta", final correction the same day: "corta só com 3 zeros
// seguidos"): at least 7 games in the competition, at most 3 zeros
// in total and never 3 zeros in a row anywhere in the sequence.
// An isolated recent zero (0,1,2,2,3…) passes; 0,0,0 is out. Who
// does not pass does not appear at all.
//
// Bug fix, later the same day ("Nenhum jogador está aparecendo, em
// nenhum jogo"): the first version stacked EVERY Regular-seal
// criterion (grounded mean near the line, no explosion, spread,
// context) as the entry gate over the stored top-5-by-average lists.
// Measured on the 44 stored matches, that left 417 of 440
// team/market screens empty and 25 matches with nobody approved
// anywhere — the site read as broken. The entry gate is the zeros
// rule the user actually stated, crossed since later the same day
// with the two layers the reds and the 5 voided bets exposed
// (2026-12-12): situação first (lesionado/suspenso never appears,
// only his probable substitute can; dúvida appears marked and
// seal-less) and the function × market matrix (passesFunctionMatrix
// below — volante does not shoot, creative does not tackle, centre
// back and forward do not foul, unless the sequence itself proves
// the exception). The full Regular profile + context filter remains
// what earns the SEAL on the row, and a
// player whose sequence is Regular but whose context bars the seal
// shows the short reason instead. The hidden unavailable starters
// are counted so the page can say how many were left out of this
// market. A substitute who also holds his own line in the list is
// one candidate, not two — he shows once, with the substitute
// identification. Stored data is never deleted by this: the filter
// is display-only, so matches saved under the old top-5 model are
// filtered on screen, and future pulls save only who passes the
// whole entry rule (see refreshMatches in actions.ts).
function hasThreeConsecutiveZeros(sequence: number[]): boolean {
  let run = 0;
  for (const v of sequence) {
    run = v === 0 ? run + 1 : 0;
    if (run >= 3) return true;
  }
  return false;
}

function passesZerosRule(sequence: number[]): boolean {
  if (sequence.length < 7) return false;
  if (hasThreeConsecutiveZeros(sequence)) return false;
  return sequence.filter((v) => v === 0).length <= 3;
}

// Exceção da linha 0,5 (ordem do usuário, 2026-12-18: "geralmente
// 0,5 a odd só vai vir boa se também tiver zeros, porque senão é
// esmagada a odd" → "nas 0,5 você pode considerar abrir exceção,
// até uns 4 zeros na média"): no futebol, a linha 0,5 aceita até
// 4 zeros na sequência e frequência de 6 de 10 (60%) nas
// Melhores; as demais linhas seguem no máximo 3 zeros e no piso
// de 70%. É só a 0,5 que já valia — função verdadeiramente
// inesperada no mercado com prova na sequência, rebaixada abaixo
// da 1,5 principal: a prova aqui é o perfil de valor na 0,5
// (valueProfileFor — função inesperada de verdade, média baixa
// de no máximo 0,9, frequência na faixa de valor, pelo menos 2
// acertos nos 5 jogos recentes), que com 4 zeros em 10 jogos é
// exatamente o 6 de 10. Sem esse perfil, 4 zeros continua fora
// de lista e Melhores como antes (função esperada/secundária/
// desconhecida na 0,5 segue sendo a odd baixa cortada em
// 2026-12-18, e 3 zeros seguidos continua cortando). Dúvida com
// 4 zeros continua fora (dúvida não é exceção); banco marcado
// segue visível marcado como já era, e quem qualifica pela
// exceção não é mais "só pela exceção do banco". O selo Regular
// não muda (4 zeros nunca ganha selo, frequência do selo segue
// 70%): quem carrega o jogador é o perfil de valor, como já
// carregava o escondido de 6 de 10. NBA intocada: o corte de 3
// zeros e o piso de 70%/80% dela são os do núcleo comum.
export const FOOTBALL_HALF_LINE_MAX_ZEROS = 4;
export const FOOTBALL_HALF_LINE_MIN_HIT_RATIO = 0.6;

export function footballMaxZerosForLine(line: number): number {
  return line === 0.5
    ? FOOTBALL_HALF_LINE_MAX_ZEROS
    : MAX_ZEROS_IN_SEQUENCE;
}

export function meetsFootballBestFrequency(
  line: number,
  hits: number,
  games: number,
): boolean {
  if (games <= 0) return false;
  const floor =
    line === 0.5 ? FOOTBALL_HALF_LINE_MIN_HIT_RATIO : BEST_MIN_HIT_RATIO;
  return hits / games >= floor;
}

// O jogador de 4 zeros que a exceção da 0,5 deixa entrar: perfil
// de valor na linha 0,5 (os demais critérios intactos) e nunca 3
// zeros seguidos. Quem chama decide a situação (dúvida fora,
// banco marcado como já era). Zagueiro em mercado de chute não
// entra nem pela exceção (ordem do usuário, 2026-12-18, caso
// Kaiki: "em compensação tira chutes que for zagueiro" — ver
// passesFunctionMatrix abaixo).
function halfLineZerosException({
  stat,
  position,
  sequence,
  adjustedMean,
  confrontoBoostPct,
}: {
  stat: StatKey;
  position: string | null;
  sequence: number[];
  adjustedMean: number;
  confrontoBoostPct: number | null;
}): boolean {
  if (isCentreBackInShotMarket(stat, position)) return false;
  if (zerosInSequence(sequence) !== FOOTBALL_HALF_LINE_MAX_ZEROS)
    return false;
  if (hasThreeConsecutiveZeros(sequence)) return false;
  const value = valueProfileFor({
    stat,
    position,
    sequence,
    adjustedMean,
    confrontoBoostPct,
  });
  return value?.line === 0.5;
}

// Matriz função × mercado (user request, 2026-12-12, from the reds:
// "não adianta apostar em volante pra chutar… é mais fácil atacantes,
// pontas e moderavelmente laterais" — Olasagasti, holding mid, 90
// minutes and 0 shots; Neuhaus, creative, does not tackle; Querfeld,
// centre back, and Marino, forward, do not foul). Function is now an
// ENTRY gate for the list, not only a seal filter. Three bands per
// market, by Portuguese position, matched tolerantly by term and
// accent-insensitively; an absent or unrecognised position never bars.
// - normal: enters on the zeros rule alone;
// - moderado: only with strong frequency — the 0,5 line cleared in
//   8 de 10 or more (same 80% in a shorter sequence);
// - fora: the same proof — 8 de 10 or more on the 0,5 line.
// Duas ordens do usuário em 2026-12-18, caso Kaiki (Como, lateral
// esquerdo, chutes 0/1/2/0/1/2/3, média 1,29, 5 de 7 acima de 0,5,
// odd 3,50 na 0,5 perdida porque a coleta guardava só 5 em chutes
// e a matriz exigia 6 de 7): "coleta 8 em chutes e afrouxa
// lateral" e, em compensação, "tira chutes que for zagueiro".
// - Lateral/ala em CHUTES (só Chutes — chutes de fora da área e
//   chutes a gol seguem nos 80%): a prova do moderado passa a ser
//   70% na linha 0,5 (5 de 7) E média da sequência de pelo menos
//   1,2. Frequência afrouxa, média aperta.
// - Método dos escondidos (ordem do usuário, 2026-12-19, caso
//   Nadir Zortea, ala do Bologna, chutes 1/1/2/1/1/0/0/1/2/2,
//   média 1,10, 8 de 10 na 0,5, fora pelo piso de 1,2): lateral/
//   ala em CHUTES com média da sequência entre 0,90 e 1,30,
//   linha 0,5 batida em pelo menos 7 de 10 (70%, mesma proporção
//   em sequência mais curta) e no máximo 3 zeros também aprova,
//   mesmo com média abaixo de 1,2 — é o perfil que o corte
//   escondia e a casa precifica pelo papel defensivo. Ordem de
//   2026-12-21 ("Coloca oito de dez"): nos jogos de 2026-12-26
//   em diante esse perfil exige 8 de 10 (80%, mesma proporção em
//   sequência mais curta); antes de 26/12 segue 7 de 10, sem
//   mudar jogo anterior retroativamente. A prova anterior
//   continua valendo por cima (média de pelo menos 1,2 com 70%
//   segue aprovando pelo caso Kaiki, e o banco com mais de 3
//   zeros segue pela exceção do banco); nenhum outro perfil
//   afrouxa — meia central em chutes, lateral/ala em chutes de
//   fora da área e em chutes a gol seguem nos 80%, e média
//   abaixo de 0,90 ou frequência abaixo do piso da data
//   continua fora por esse método. A coleta futura salva esse
//   perfil dentro da cota de até 8 aprovados por time em Chutes
//   (ENTRY_RULE_PT); listas e Melhores exibem pelas regras
//   existentes (ordem dos 5, selo, destaque e forte das
//   Melhores inalterados).
// - Zagueiro em Chutes, Chutes de fora da área e Chutes a gol:
//   fora de vez, sem prova excepcional e sem exceção da linha
//   0,5 — não aparece na lista nem nas Melhores (a Melhores lê
//   esta mesma lista aprovada), nem como sub-linha de quem entrou
//   no lugar do banco, nem como cabeçalho de indisponível. O dado
//   já salvo fica guardado, só oculto; a coleta futura não salva
//   zagueiro como aprovado nesses mercados e a cota de chutes
//   sobe para 8 aprovados/time (ENTRY_RULE_PT em actions.ts), com
//   no máximo 5 exibidos como sempre.
// Cruzamento inesperado (user complement, 2026-12-12): the valuable
// player is the unexpected crossing WITH proof in the sequence —
// ala/lateral shooting, ponta/atacante tackling (his expected
// markets are shots and fouls suffered, so the tackles odd comes
// high), zagueiro suffering fouls, volante shooting from outside,
// atacante committing fouls. Unexpected function WITHOUT proof
// stays a trap and out of the list; with strong frequency (8 de 10
// or more on the line) he enters in both the moderado and fora
// bands and rises to the top of the approved list (see
// valueScoreFor, silent ordering only, no on-screen label) — he is
// the main target, not a discounted band. The zeros rule still applies
// on top. A goleiro never crosses: a goalkeeper sequence in these
// markets is a data error, not value. Each market is judged on its
// own sequence only: a clean tackle is not a foul, so tackles
// never release fouls committed.
type PositionBand =
  | "goleiro"
  | "zagueiro"
  | "lateral"
  | "ala"
  | "volante"
  | "meiaCentral"
  | "meiaOfensivo"
  | "ponta"
  | "atacante";

function positionBand(position: string | null): PositionBand | null {
  if (!position) return null;
  const pos = position
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  if (pos.includes("goleiro")) return "goleiro";
  if (pos.includes("zagueiro")) return "zagueiro";
  if (pos.includes("lateral")) return "lateral";
  if (/\bala\b/.test(pos)) return "ala";
  if (pos.includes("volante") || pos.includes("defensivo")) return "volante";
  if (pos.includes("meia ofensivo") || pos.includes("meia criativo"))
    return "meiaOfensivo";
  if (pos.includes("ponta")) return "ponta";
  if (
    pos.includes("centroavante") ||
    pos.includes("atacante") ||
    pos.includes("segundo atacante")
  )
    return "atacante";
  if (pos.includes("meia")) return "meiaCentral";
  return null;
}

const FUNCTION_MATRIX: Record<
  StatKey,
  { normal: PositionBand[]; moderado: PositionBand[] }
> = {
  // Chutes, chutes a gol e chutes fora da área: atacante/ponta/meia
  // ofensivo normal; lateral e ala moderado (em Chutes, com a
  // prova afrouxada de 2026-12-18 — 70% e média ≥ 1,2 — e, desde
  // 2026-12-19, o método dos escondidos: média 0,90–1,30, 7 de 10
  // na 0,5 antes de 2026-12-26 e 8 de 10 de 26/12 em diante
  // (ordem de 2026-12-21), no máximo 3 zeros); volante
  // fora com prova; zagueiro fora de vez nos três (2026-12-18) e
  // goleiro fora sempre (chutes a gol: user correction,
  // 2026-12-13 — the same bands, in Süper Lig and Coppa Italia
  // only).
  // The non-defensive central mid sits in moderado — he is not the
  // holding mid the user cut, but he still has to prove it in the
  // sequence.
  shots: {
    normal: ["atacante", "ponta", "meiaOfensivo"],
    moderado: ["lateral", "ala", "meiaCentral"],
  },
  shotsOnTarget: {
    normal: ["atacante", "ponta", "meiaOfensivo"],
    moderado: ["lateral", "ala", "meiaCentral"],
  },
  shotsOutsideBox: {
    normal: ["atacante", "ponta", "meiaOfensivo"],
    moderado: ["lateral", "ala", "meiaCentral"],
  },
  // Desarmes: volante, meia central, lateral, ala e zagueiro normal;
  // meia ofensivo e ponta moderado; atacante (e goleiro) fora.
  tackles: {
    normal: ["volante", "meiaCentral", "lateral", "ala", "zagueiro"],
    moderado: ["meiaOfensivo", "ponta"],
  },
  // Faltas cometidas: volante, meia central, lateral e ala normal;
  // zagueiro, ponta e meia ofensivo moderado; atacante (e goleiro)
  // fora.
  foulsCommitted: {
    normal: ["volante", "meiaCentral", "lateral", "ala"],
    moderado: ["zagueiro", "ponta", "meiaOfensivo"],
  },
  // Faltas sofridas: ponta, meia ofensivo, atacante e ala normal —
  // the ala lives on the ball up the flank, unlike the lateral, who
  // is moderado with the central mid; zagueiro, goleiro e volante fora.
  foulsSuffered: {
    normal: ["ponta", "meiaOfensivo", "atacante", "ala"],
    moderado: ["lateral", "meiaCentral"],
  },
};

// Strong proof on the line: the 0,5 line cleared in 8 de 10 or
// more (same 80% in a shorter sequence) — the cruzamento
// inesperado bar, shared by the matrix, the context filter and the
// price signal.
function hasStrongProof(sequence: number[]): boolean {
  const games = sequence.length;
  if (games === 0) return false;
  return hitsOnLine(sequence, 0.5) >= Math.ceil(games * 0.8);
}

// Mercados de chute (2026-12-18): Chutes, Chutes de fora da área
// e Chutes a gol — onde o zagueiro saiu de vez e onde a coleta
// futura guarda até 8 aprovados/time.
function isShotMarket(stat: StatKey): boolean {
  return (
    stat === "shots" || stat === "shotsOnTarget" || stat === "shotsOutsideBox"
  );
}

// Zagueiro em mercado de chute (ordem do usuário, 2026-12-18):
// fora das listas e das Melhores, sem apagar o dado salvo. Vale
// para a linha própria, para a sub-linha de quem entrou no lugar
// do banco e para o cabeçalho do indisponível — quem chama decide
// o substituto pelos números dele, sem o nome do zagueiro.
function isCentreBackInShotMarket(
  stat: StatKey,
  position: string | null,
): boolean {
  return isShotMarket(stat) && positionBand(position) === "zagueiro";
}

// Prova afrouxada do lateral/ala em Chutes (2026-12-18, caso
// Kaiki 5 de 7, média 1,29): 70% na linha 0,5 e média da
// sequência de pelo menos 1,2. Conta inteira, sem float: acertos
// × 10 ≥ jogos × 7 e soma × 5 ≥ jogos × 6. De 2026-12-26 em
// diante (ordem de 2026-12-21, "Coloca oito de dez") ela não
// aprova dentro da faixa do método dos escondidos: média
// 0,90–1,30 exige 8 de 10 pelo perfil abaixo, sem alternativa
// de 70% — a prova anterior segue valendo acima de 1,30 e nos
// jogos antes de 26/12.
function hasFullBackShotsProof(
  sequence: number[],
  matchDate: string,
): boolean {
  const games = sequence.length;
  if (games === 0) return false;
  const hits = hitsOnLine(sequence, 0.5);
  const sum = sequence.reduce((total, v) => total + v, 0);
  if (
    matchDate >= HIDDEN_FULL_BACK_EIGHT_OF_TEN_FROM &&
    sum * 10 <= games * 13
  )
    return false;
  return hits * 10 >= games * 7 && sum * 5 >= games * 6;
}

// Método dos escondidos (ordem do usuário, 2026-12-19, caso
// Nadir Zortea): lateral/ala em Chutes com média da sequência
// entre 0,90 e 1,30, linha 0,5 batida em pelo menos 7 de 10
// (70%, mesma proporção em sequência mais curta — 5 de 7, 6 de
// 8) e no máximo 3 zeros aprova mesmo abaixo do piso de média
// 1,2 da prova acima. Ordem de 2026-12-21 ("Coloca oito de
// dez"): jogo de 2026-12-26 em diante exige 8 de 10 nesse
// perfil (80%, mesma proporção em sequência mais curta — 6 de
// 7, 7 de 8, 8 de 9); jogo antes de 26/12 mantém 7 de 10, sem
// retroagir. Conta inteira, sem float: acertos × 10 ≥ jogos ×
// 7 (ou × 8 de 26/12 em diante), soma × 10 entre jogos × 9 e
// jogos × 13, zeros ≤ 3. A faixa de média é a do perfil
// aprovado pelo usuário: abaixo de 0,90 continua fora mesmo
// com frequência alta, e acima de 1,30 quem aprova é a prova
// anterior, inalterada.
export const HIDDEN_FULL_BACK_EIGHT_OF_TEN_FROM = "2026-12-26";

function hasHiddenFullBackShotsProfile(
  sequence: number[],
  matchDate: string,
): boolean {
  const games = sequence.length;
  if (games === 0) return false;
  const hits = hitsOnLine(sequence, 0.5);
  const sum = sequence.reduce((total, v) => total + v, 0);
  const frequencyFloor =
    matchDate >= HIDDEN_FULL_BACK_EIGHT_OF_TEN_FROM ? 8 : 7;
  return (
    hits * 10 >= games * frequencyFloor &&
    sum * 10 >= games * 9 &&
    sum * 10 <= games * 13 &&
    zerosInSequence(sequence) <= MAX_ZEROS_IN_SEQUENCE
  );
}

function passesFunctionMatrix(
  stat: StatKey,
  position: string | null,
  sequence: number[],
  matchDate: string,
): boolean {
  const band = positionBand(position);
  if (band === null) return true;
  if (band === "goleiro") return false;
  // Zagueiro em chutes: fora de vez, sem prova que libere
  // (2026-12-18) — nem 9 de 10, nem exceção da linha 0,5.
  if (band === "zagueiro" && isShotMarket(stat)) return false;
  const matrix = FUNCTION_MATRIX[stat];
  if (matrix.normal.includes(band)) return true;
  // Lateral/ala em Chutes: prova própria afrouxada (70% e média
  // da sequência ≥ 1,2), no lugar dos 80% do moderado — ou o
  // método dos escondidos (2026-12-19): média 0,90–1,30, 7 de 10
  // na 0,5 antes de 2026-12-26 e 8 de 10 de 26/12 em diante
  // (2026-12-21), no máximo 3 zeros, mesmo abaixo de 1,2. De
  // 26/12 em diante, dentro da faixa 0,90–1,30 só o 8 de 10
  // aprova: a prova de 70% não contorna o piso novo.
  if (stat === "shots" && (band === "lateral" || band === "ala"))
    return (
      hasFullBackShotsProof(sequence, matchDate) ||
      hasHiddenFullBackShotsProfile(sequence, matchDate)
    );
  // Moderado and fora alike: the unexpected crossing enters only
  // with strong proof in the sequence; without it he stays out.
  return hasStrongProof(sequence);
}

export interface ApprovedPlayer {
  name: string;
  position: string | null;
  average: number;
  sequence: number[];
  // This player's own context adjustment in this market (display
  // version, null below ±3%): the team adjustment redistributed by
  // defensive depth under a clear technical difference after the
  // official-lineup confirmation — the advanced containment keeps
  // it in full, the protected central centre-back does not receive
  // it. Exactly the team adjustment in every other case.
  adjustmentPct: number | null;
  // The Regular seal, when the full profile + context pass; null for
  // a player who passed the entry rule but not the seal.
  regular: Regular | null;
  // Why the seal was barred by context, when the sequence alone was
  // Regular; null otherwise.
  contextReason: string | null;
  // The unavailable starter this player probably replaces, when he
  // is a probable substitute; null for a normal line.
  substituteOf: string | null;
  // Lesionado/suspenso starters this player probably replaces, with
  // their own average and sequence (user request, 2026-12-17: "quando
  // um jogador estiver suspenso ou lesionado, logo abaixo mostra uma
  // seta apontando o provável substituto e as médias dele"). The
  // unavailable starter renders muted at the top of this player's
  // row, an arrow under him points to the substitute — this row,
  // with his average and sequence — so the pair reads in one place
  // and nobody is duplicated. The entry rule is unchanged: the
  // substitute only stands here when he himself passed it, and an
  // unavailable starter whose substitute did not pass stays hidden
  // (counted in the note under the table).
  unavailableStarters: {
    name: string;
    position: string | null;
    average: number | null;
    sequence: number[];
    reason: "lesionado" | "suspenso" | null;
  }[];
  // Situação (user request, 2026-12-12): true when the player is in
  // dúvida — he appears marked "Dúvida" and never earns the seal.
  // Lesionado/suspenso never stand as candidates themselves; they
  // only head their probable substitute's row (unavailableStarters).
  doubt: boolean;
  // Banco (user decision, 2026-12-13: "Só marcar banco, sem tirar da
  // lista"): true when the player starts on the bench in the official
  // XI — he stays in the list with his average and sequence, marked
  // "Banco", and earns neither the Regular seal nor the yellow
  // highlight, the same treatment as dúvida. Nobody is promoted in
  // his place for being benched.
  bench: boolean;
  // Exceção do corte de 3 zeros (ordem do usuário, 2026-12-18,
  // aplicada no futebol como na NBA): true só quando esta linha
  // está visível unicamente porque o jogador está marcado "Banco"
  // com mais de 3 zeros na sequência — sem a exceção, a regra dos
  // zeros a tiraria da lista. Linha só da exceção não ganha selo
  // nem destaque (banco já não ganhava), não entra nas Melhores
  // nem no Confronto direto e não oferece "+ Bilhete" (quem já
  // estava no bilhete continua podendo tirar; a seleção salva
  // não é apagada). Completamente zerado continua fora mesmo no
  // banco, e dúvida com mais de 3 zeros continua fora — dúvida
  // não é exceção. Interno: nenhum texto novo na tela.
  benchZerosException: boolean;
  // Who entered in his place (user request, 2026-12-13, the detail
  // missing from the Banco mark: "quem iria supostamente entrar no
  // lugar, além de mostrar as médias tb"): the probable substitute
  // embedded in the benched player's line, with his own average and
  // sequence, shown in a sub-row below the benched player. Null when
  // no substitute was identified, and also when the substitute is
  // himself among the 5 shown in this market (2026-12-18: he is a
  // candidate of his own, judged on his own numbers) — then he
  // shows once, there, with the "Provável substituto de X" seal
  // (substituteOf above), never duplicated under the benched player.
  benchSubstitute: {
    name: string;
    position: string | null;
    average: number;
    sequence: number[];
    unavailableReason: "duvida" | "banco" | null;
    // Substituto ele mesmo no banco com mais de 3 zeros
    // (2026-12-18): continua visível marcado "Banco" na
    // sub-linha, inclusive quando o jogador do banco também tem
    // mais de 3 zeros, mas sem "+ Bilhete" — salvo tirar quem já
    // estava selecionado, sem apagar a seleção.
    benchZerosException: boolean;
  } | null;
  // Valor silencioso (user rules, 2026-12-12, from 14 real odd
  // proofs he brought one by one): the book prices by position
  // stereotype, so the valuable player is the one it is not
  // looking at — a secondary or unexpected function in this
  // market with proof in the sequence, a moderate mean glued to
  // the line, frequency of 6 or 7 de 10 (8 de 10 or more only
  // keeps value when the crossing is very unexpected on the 1,5
  // line or above). The expected function with high frequency is
  // the favourite the book already saw: Franck Kessié, volante,
  // faltas cometidas 0,5 in 7 de 8, paid 1,21; Adam Wharton,
  // meia central, desarmes 1,5 in 8 de 10, paid 1,48; Bobby
  // Thomas, zagueiro, faltas cometidas 0,5 in 8 de 10, paid
  // 1,40. None of them is value, however pretty the sequence.
  // This score only orders the approved list, silently — no
  // wording about it ever reaches the screen or aria labels
  // (user request, 2026-12-12); who enters is still decided by
  // situação, zeros and the function matrix, and the Regular
  // seal above is unchanged (7 de 10 para cima).
  valueScore: number;
  // Destaque amarelo = critério de valor, separado do selo
  // (user approval, 2026-12-12: "Pode prosseguir", for every
  // stored match). It lights only when ALL of these hold: the
  // confronto context is calculated for the match, the script is
  // balanced or against this market within a window (raw
  // adjustment at most +15% — an extreme favourable script above
  // +15% is the obvious one the book already priced, Rubén García
  // ponta desarmes against Real Madrid at 1,32; a script against
  // the market inflates the price instead, Dayot Upamecano faltas
  // cometidas 1,5 in 8 de 10 with −10% adjustment at 2,80 — but
  // only down to the −10% floor the user ordered on 2026-12-17:
  // below −10% the context against is too strong and the mean is
  // simply weak for that script, so no path highlights, not even
  // the Confronto direto one — Jonathan Tah, zagueiro do Bayern
  // dominante, desarmes 1,5 in 6 de 10 with −15%, and Manuel
  // Akanji, Inter dominante, desarmes 1,5 in 5 de 10 with −16%
  // rescued via confronto, both lit and both were cut by this
  // floor), the
  // function is secondary or unexpected in this market with
  // proof in the sequence, the mean is moderate and glued to
  // the line, the frequency is the value band (6 or 7 de 10;
  // 8 de 10 or more only for the very unexpected crossing on
  // the 1,5 line or above, the Upamecano profile), and the
  // player is available with no dúvida. In Desarmes the
  // Confronto direto also counts: when the opponent on the same
  // side is dispossessed far above this match's reference, the
  // tackler can light even below the value frequency — Fabio
  // Gruber, zagueiro, desarmes 1,5 in only 4 de 8, against Igor
  // Matanović desarmado 2,0×/jogo, adjusted expectation 2,6,
  // paid 1,71. The highlight does not need the Regular seal
  // (the escondido de 6 de 10, Mariano Troilo zagueiro desarmes
  // 1,5 at 1,71, has none) and the seal does not need the
  // highlight (Kessié and Wharton keep the common Regular).
  // The line weighs as much as the function (user approval,
  // 2026-12-12, from a real proof pair in Lazio x Roma): the
  // 0,5 line in an expected or almost-expected function never
  // highlights, even at 6 or 7 de 10 in a balanced script —
  // Romano Floriani Mussolini, lateral direito, faltas
  // cometidas 0,5 in 7 de 10, paid 1,18, the same dead price
  // as Kessié's 1,21; a lateral or ala fouling once, a volante
  // or meia central fouling once, a ponta tackling once are
  // all almost expected, and the book knows it. The 0,5 line
  // only highlights on a truly unexpected crossing with a low
  // mean — Rafa Marín, zagueiro, faltas sofridas 0,5 with a
  // low mean, paid 1,76. And the 1,5 line or above in an
  // unexpected function highlights even below the value
  // frequency when the adjusted expectation sits near the
  // line and recent games prove the high numbers — Danilho
  // Doekhi, zagueiro, faltas cometidas 1,5 in only 3 de 7,
  // expectation 1,3, paid 2,66: the high line in the
  // unexpected function is where the price inflates.
  // Visual only, as before: thin yellow side line on the row,
  // and the seal filled yellow when the player also holds it;
  // no new word on screen.
  highlighted: boolean;
  // The line (0,5, 1,5 or 2,5) of this player's value profile,
  // null when he has none. Internal only — never rendered; it
  // exists so the line priority (2026-12-18: 1,5 principal, 0,5
  // só inesperada com prova, 2,5 só excepcional) can be counted
  // and calibrated by line.
  valueLine: number | null;
  // Linha 0,5 inesperada com prova (user order, 2026-12-18:
  // "na maioria das linhas 0.5 a odd tá baixa, nem compensa —
  // prioriza 1,5 e rebaixa 0,5"): true only when the function is
  // truly unexpected in this market (the valueProfileFor reading
  // — ponta tackling once stays almost expected) AND the
  // sequence proves the crossing: a 0,5 value profile (low mean,
  // 6–7 de 10) or the strong-proof bar the cruzamento inesperado
  // already uses (0,5 cleared in 8 de 10 or more — zagueiro em
  // faltas sofridas, volante chutando). Expected, secondary and
  // unknown functions never carry it: their 0,5 is the low odd
  // the user cut, so it neither enters the Melhores nor leads a
  // list (isFootballBestStrong / compareFootballBest). Internal
  // only — never rendered.
  unexpectedHalfProof: boolean;
}

// How the book's stereotype sees this function in this market
// (2026-12-12 value rules): "esperada" is the core function the
// price is built on (volante/meia central tackling and fouling,
// atacante/ponta/meia ofensivo shooting and suffering fouls) —
// never value, however frequent. "secundaria" is the supporting
// player in a compatible market the stereotype underprices
// (zagueiro/lateral/ala tackling — Marcos Alonso, zagueiro,
// desarmes 1,5 in 7 de 10 at 2,10; lateral/ala fouling; ala
// suffering fouls; lateral/ala/meia central shooting).
// "inesperada" is the crossing itself (zagueiro fouling or
// suffering fouls, ponta/atacante tackling, volante shooting…).
// "desconhecida" is a stored line with no position: it cannot
// prove a secondary or unexpected function, so the plain value
// band never counts for it — only the extreme profile on the
// 1,5 line or above, 8 de 10 or more with the mean glued to
// the line, where the low line alone does not crush the price
// (the stored Upamecano lines carry no position).
type ValueFunction = "esperada" | "secundaria" | "inesperada" | "desconhecida";

const SECONDARY_BANDS: Record<StatKey, PositionBand[]> = {
  shots: ["lateral", "ala", "meiaCentral"],
  shotsOnTarget: ["lateral", "ala", "meiaCentral"],
  shotsOutsideBox: ["lateral", "ala", "meiaCentral"],
  tackles: ["lateral", "ala", "zagueiro"],
  foulsCommitted: ["lateral", "ala"],
  foulsSuffered: ["ala", "lateral", "meiaCentral"],
};

const UNEXPECTED_BANDS: Record<StatKey, PositionBand[]> = {
  shots: ["volante", "zagueiro"],
  shotsOnTarget: ["volante", "zagueiro"],
  shotsOutsideBox: ["volante", "zagueiro"],
  tackles: ["meiaOfensivo", "ponta", "atacante"],
  foulsCommitted: ["zagueiro", "ponta", "meiaOfensivo", "atacante"],
  foulsSuffered: ["zagueiro", "volante"],
};

function valueFunction(stat: StatKey, position: string | null): ValueFunction {
  const band = positionBand(position);
  if (band === null) return "desconhecida";
  if (UNEXPECTED_BANDS[stat].includes(band)) return "inesperada";
  if (SECONDARY_BANDS[stat].includes(band)) return "secundaria";
  return "esperada";
}

interface ValueProfile {
  line: number;
  hits: number;
  games: number;
  mean: number;
  // True when the profile only stands because the Confronto
  // direto target cedes far above the reference (Gruber case).
  viaConfronto: boolean;
}

// The value profile of one sequence in one market, or null when
// the player is not the hidden profile: expected function,
// mean far from every line or so high the book already moved
// the line (adjusted mean over 2,2 — the Zaccagni lesson),
// frequency outside the value band without a very unexpected
// crossing on the 1,5 line or above, or a stale profile (fewer
// than 2 clearances in the 5 most recent games). The mean is
// the sequence's own, so it describes the boxes on screen; the
// context adjustment only vetoes the already-seen very high
// mean. In Desarmes, a clear Confronto direto pair (boost of
// at least +15% from the saved dispossessed data, expectation
// at least half a point above the line) lets a lower frequency
// stand — who he faces on his side is part of his value.
// The line weighs as much as the function (2026-12-12, the
// Mussolini/Doekhi proof pair): the 0,5 line stands only on a
// truly unexpected crossing with a low mean (at most 0,9) —
// secondary is almost expected at 0,5 (lateral/ala fouling,
// ala suffering fouls, zagueiro/lateral tackling once), and
// so is a ponta tackling once, however unexpected his band;
// the 1,5 line or above in an unexpected function stands even
// below the value frequency (down to the Doekhi 3 de 7)
// when the adjusted expectation is near the line and the
// recent games prove the high numbers.
// Prioridade de linha (user order, 2026-12-17): that "1,5 or
// above" is now the 1,5 line itself. Above 1,5 the odd is
// already low, so the 2,5 line no longer stands on the plain
// value band (6–7 de 10) nor on the low-frequency unexpected
// crossing — only on the exceptional profile, the very
// unexpected crossing at 8 de 10 or more (the Upamecano shape
// moved up a line), and even then it is picked after a
// qualifying 0,5/1,5 candidate and demoted in the ordering
// (valueScoreFor). The 0,5 × 1,5 reading is unchanged.
function valueProfileFor({
  stat,
  position,
  sequence,
  adjustedMean,
  confrontoBoostPct,
}: {
  stat: StatKey;
  position: string | null;
  sequence: number[];
  adjustedMean: number;
  confrontoBoostPct: number | null;
}): ValueProfile | null {
  const fn = valueFunction(stat, position);
  if (fn === "esperada") return null;
  if (adjustedMean > 2.2) return null;
  const games = sequence.length;
  if (games < 7) return null;
  const mean = averageOf(sequence);
  const band = positionBand(position);
  const candidates: ValueProfile[] = [];
  for (const line of [0.5, 1.5, 2.5]) {
    if (fn === "desconhecida" && line < 1.5) continue;
    // Linha 0,5 (2026-12-12): expected or almost-expected
    // function never stands, whatever the frequency — lateral
    // or ala fouling once (Mussolini, 1,18), ponta tackling
    // once. Only the truly unexpected crossing with a low
    // mean stands (Rafa Marín, zagueiro suffering fouls, mean
    // under 0,9, paid 1,76); a higher mean at 0,5 is the
    // favourite the book already priced.
    if (line === 0.5) {
      const trulyUnexpected =
        fn === "inesperada" && !(stat === "tackles" && band === "ponta");
      if (!trulyUnexpected || mean > 0.9) continue;
    }
    if (Math.abs(mean - line) > 0.5) continue;
    const hits = hitsOnLine(sequence, line);
    const ratio = hits / games;
    const recentHits = hitsOnLine(sequence.slice(0, 5), line);
    if (recentHits < 2) continue;
    // 6 or 7 de 10 (the same band in a shorter sequence: 5 de 8,
    // 6 de 8, 7 de 9…); 8 de 10 or more is the favourite the
    // book saw, unless the crossing is very unexpected on the
    // 1,5 line or above (Upamecano), where the stereotype still
    // inflates the price. The plain value band is a 0,5/1,5
    // reading only (2026-12-17 line priority): on the 2,5 line
    // 6–7 de 10 is the low odd the user cut, so only the
    // exceptional very-unexpected 8-de-10-or-more profile below
    // can stand there.
    const valueFrequency =
      line <= 1.5 && fn !== "desconhecida" && ratio >= 0.6 && ratio < 0.8;
    const highFrequencyVeryUnexpected =
      ratio >= 0.8 && line >= 1.5 && (fn === "inesperada" || fn === "desconhecida");
    // Linha 1,5 em função inesperada (2026-12-12; restrita à
    // 1,5 pela prioridade de linha de 2026-12-17 — na 2,5 essa
    // frequência baixa é a odd baixa que o usuário cortou):
    // below the value frequency the profile still stands when
    // the adjusted expectation sits near the line and recent
    // games prove the high numbers (recentHits above) — the
    // Doekhi case, zagueiro fouling, 3 de 7 on the 1,5 line,
    // expectation 1,3, paid 2,66. The high line is what
    // inflates the price in the unexpected function; the
    // frequency alone understates him. The floor is the proof
    // itself — Doekhi's 3 de 7 proportion; 4 de 10 sits below
    // it and stays out, there the sequence has not proved the
    // high line yet. The high numbers must be recent proof,
    // not old history: at least 2 clearances in the 5 most
    // recent games and at least one in the 3 most recent —
    // Doekhi opened 2/2, so he stands; a profile whose
    // clearances all sit at the back of the sequence does not.
    const lowFrequencyUnexpected =
      fn === "inesperada" &&
      line === 1.5 &&
      ratio >= 0.42 &&
      ratio < 0.6 &&
      adjustedMean >= line - 0.35 &&
      adjustedMean <= line + 0.5 &&
      recentHits >= 2 &&
      sequence.slice(0, 3).some((v) => v > line);
    const viaConfronto =
      stat === "tackles" &&
      line <= 1.5 &&
      fn !== "desconhecida" &&
      confrontoBoostPct !== null &&
      confrontoBoostPct >= 15 &&
      ratio >= 0.4 &&
      mean * (1 + confrontoBoostPct / 100) >= line + 0.5;
    if (
      !valueFrequency &&
      !highFrequencyVeryUnexpected &&
      !lowFrequencyUnexpected &&
      !viaConfronto
    ) {
      continue;
    }
    candidates.push({
      line,
      hits,
      games,
      mean,
      viaConfronto:
        viaConfronto &&
        !valueFrequency &&
        !highFrequencyVeryUnexpected &&
        !lowFrequencyUnexpected,
    });
  }
  if (candidates.length === 0) return null;
  // Prioridade de linha (2026-12-17): a qualifying 0,5/1,5
  // candidate is picked before the exceptional 2,5 one; between
  // 0,5 and 1,5 nothing changes — the plain value band first,
  // then the frequency closest to the 6–7 de 10 sweet spot.
  candidates.sort(
    (a, b) =>
      Number(a.line === 2.5) - Number(b.line === 2.5) ||
      Number(a.viaConfronto) - Number(b.viaConfronto) ||
      Math.abs(a.hits / a.games - 0.67) - Math.abs(b.hits / b.games - 0.67),
  );
  return candidates[0] ?? null;
}

// The traps that also kill the highlight even when the profile
// is value: the foul markets die when the team that has to
// commit the fouls barely fouls (under 10 per game, only when
// the number exists) or the referee lets everything flow
// (under 3,0 yellows per game) — the same barriers as the
// Regular context filter, with the same releases (exceptional
// 9-de-10 frequency; a strict referee above 4,5 yellows
// releasing the foul barrier at 8 de 10 or more). The
// dominance script is NOT a barrier here: balanced or against
// the market is exactly where the price inflates, bounded by
// the +15% ceiling in approvedInMarket.
function highlightBarredByRates({
  stat,
  hits,
  foulRates,
  refereeYellowPerGame,
}: {
  stat: StatKey;
  hits: number;
  foulRates: TeamFoulRates;
  refereeYellowPerGame: number | null;
}): boolean {
  if (stat !== "foulsCommitted" && stat !== "foulsSuffered") return false;
  const exceptional = hits >= 9;
  if (
    refereeYellowPerGame !== null &&
    refereeYellowPerGame < 3 &&
    !exceptional
  ) {
    return true;
  }
  const strictRelease =
    refereeYellowPerGame !== null && refereeYellowPerGame > 4.5 && hits >= 8;
  if (exceptional || strictRelease) return false;
  if (stat === "foulsSuffered") {
    return (
      foulRates.opponentCommitted !== null && foulRates.opponentCommitted < 10
    );
  }
  return foulRates.ownCommitted !== null && foulRates.ownCommitted < 10;
}

// Silent ordering by value potential (2026-12-12): the
// highlighted player first, then the value profile whose
// context is missing or extreme (he still rises above the
// obvious favourite — the escondido de 6 de 10 above the meia
// central de 8 de 10 — but an extreme favourable script above
// +15% demotes him, that price is already made), then the
// secondary/unexpected function, the Confronto direto boost,
// and the seal as a small tiebreak only. The expected function
// with 8-de-10-or-more frequency and the very high mean sink:
// constancy everybody sees is already priced. Dúvida sinks
// below everyone available; a context-barred seal sinks a
// little, unless the highlight already lit through the
// against-the-market script. The line weighs in the ordering
// too (2026-12-12, Mussolini/Doekhi): a 1,5-or-above profile
// in an unexpected function rises above a 0,5 seal in an
// expected or almost-expected function even when the second
// man's frequency is higher — Doekhi 3 de 7 above Mussolini
// 7 de 10 — and that 0,5 seal sinks on its own.
// Prioridade de linha (user orders, 2026-12-17 e 2026-12-18:
// 1,5 principal, 0,5 rebaixada, acima de 1,5 a odd é baixa): the
// unexpected-function bonus is the 1,5 line's alone, and whoever
// stands above the 1,5 line — an exceptional 2,5 seal/profile,
// or a plain adjusted mean in the 2,5 zone (above 2,15, the
// seal's own 1,5 ceiling) with no 0,5/1,5 seal or profile —
// sinks in the score too. Since 2026-12-18 the line tier itself
// orders first (compareFootballBest: 1,5, 0,5 inesperada com
// prova, 2,5 excepcional, resto) and this score only decides
// inside the tier; dúvida still sinks below everyone.
function valueScoreFor({
  stat,
  position,
  adjustedMean,
  profile,
  highlighted,
  seal,
  doubt,
  contextReason,
  rawAdjustmentPct,
  confrontoBoostPct,
  depthScore,
}: {
  stat: StatKey;
  position: string | null;
  adjustedMean: number;
  profile: ValueProfile | null;
  highlighted: boolean;
  seal: Regular | null;
  doubt: boolean;
  contextReason: string | null;
  rawAdjustmentPct: number | null;
  confrontoBoostPct: number | null;
  // Defensive-depth ordering (2026-12-13): in a clear technical
  // difference after the official-lineup confirmation, the
  // dominated team's advanced containment rises above the central
  // centre-back in Desarmes/Faltas cometidas; a balanced match
  // scores 0 here for everyone (see depthOrderScore).
  depthScore: number;
}): number {
  let score = depthScore;
  if (highlighted) score += 100;
  else if (profile) {
    score += 55;
    if (rawAdjustmentPct !== null && rawAdjustmentPct > 15) score -= 35;
    if (rawAdjustmentPct !== null && rawAdjustmentPct <= -15) score -= 20;
  }
  if (profile) score += (0.5 - Math.abs(profile.mean - profile.line)) * 10;
  const fn = valueFunction(stat, position);
  // A linha pesa (2026-12-12): the high line in the unexpected
  // function is the inflated price, so it rises; a profile
  // that only stands on the 0,5 line — truly unexpected, low
  // mean — still ranks below it. Since the 2026-12-17 line
  // priority the bonus is the 1,5 line's alone: the exceptional
  // 2,5 profile takes the demotion below instead.
  if (profile && profile.line === 1.5 && fn === "inesperada") score += 15;
  if (profile && profile.line === 0.5) score -= 10;
  if (fn === "inesperada") score += 18;
  else if (fn === "secundaria") score += 12;
  else if (fn === "desconhecida") score += 4;
  else if (
    (stat === "shots" ||
      stat === "shotsOnTarget" ||
      stat === "shotsOutsideBox" ||
      stat === "foulsSuffered") &&
    (positionBand(position) === "atacante" || positionBand(position) === "ponta")
  ) {
    score -= 8;
  }
  if (confrontoBoostPct !== null && confrontoBoostPct >= 10) {
    score += Math.min(confrontoBoostPct, 30);
  }
  if (seal) {
    score += 6;
    if (fn === "esperada" && seal.hits / seal.games >= 0.8) score -= 18;
    // Linha 0,5 em função esperada ou quase esperada sinks
    // (2026-12-12): Mussolini's 7-de-10 seal at 1,18 must not
    // sit above Doekhi's 3-de-7 on the 1,5 line at 2,66, and
    // Kessié's 0,5 seal sinks the same way. A ponta tackling
    // once is almost expected too, seal or not.
    const almostExpectedAtHalf =
      fn === "esperada" ||
      fn === "secundaria" ||
      (stat === "tackles" && positionBand(position) === "ponta");
    if (seal.line === 0.5 && almostExpectedAtHalf) score -= 12;
  }
  // Prioridade de linha (2026-12-17): above the 1,5 line the
  // odd is already low, so the player sinks below the 0,5/1,5
  // players — the exceptional 2,5 seal/profile included, and
  // the plain very high mean with no 0,5/1,5 seal or profile
  // (adjusted mean above 2,15, where the book's line is the
  // 2,5; this replaces the old flat −25 above 2,2). A player
  // holding a 0,5/1,5 seal or profile never takes this sink,
  // whatever his adjusted mean.
  const priorityLine =
    (profile !== null && profile.line <= 1.5) ||
    (seal !== null && seal.line <= 1.5);
  if (
    !priorityLine &&
    (profile?.line === 2.5 || seal?.line === 2.5 || adjustedMean > 2.15)
  ) {
    score -= 40;
  }
  if (contextReason && !highlighted) score -= 12;
  if (doubt) score -= 60;
  return score;
}

export interface MarketApproval {
  // Os 5 melhores exibidos na página do jogo (ver
  // compareFootballBest): a lista aprovada cortada em 5.
  approved: ApprovedPlayer[];
  // Todos os aprovados deste time/mercado, na mesma ordem das
  // Melhores — a aba Melhores lê os fortes daqui, sem julgar
  // ninguém por outro caminho, e a página do jogo mostra os 5
  // primeiros. Interno, nunca renderizado inteiro.
  bestCandidates: ApprovedPlayer[];
  // Distinct unavailable starters hidden from this market's list.
  hiddenUnavailable: number;
}

// Mesmo sistema da aba Melhores (ordem do usuário, 2026-12-18):
// forte é quem a aba mostraria neste mercado — destaque, selo
// Regular ou perfil de valor sem contexto contra barrando o selo,
// disponível (dúvida/banco ficam marcados na página do jogo, mas
// não são fortes nem entram nas Melhores). Prioridade de linha
// (2026-12-18, "prioriza 1,5 e rebaixa 0,5"): a 1,5 é a linha
// principal e entra como antes; a 0,5 só é forte quando é função
// inesperada com prova na sequência (unexpectedHalfProof —
// zagueiro em faltas sofridas com 8 de 10, perfil de valor 0,5
// de média baixa), porque a 0,5 de função esperada, secundária
// ou desconhecida é a odd baixa que nem compensa — o selo
// Regular 0,5 dele continua na linha da página do jogo, só não
// ocupa as Melhores nem lidera a lista. A 2,5 segue só
// excepcional (selo/perfil de frequência excepcional) e
// rebaixada na ordem. O destaque já carrega o piso de contexto
// contra de −10% — nada disso muda aqui.
// Frequência mínima de 70% na linha do card (ordem do usuário,
// 2026-12-18: nas Melhores só 7/10, 8/10, 9/10, 10/10): era o
// vazamento dos outros dias — o selo Regular já exigia 70%, mas
// o destaque/perfil de valor entrava pela faixa de valor (6-7 de
// 10), pela função inesperada de frequência baixa (desde 3 de 7)
// e pelo confronto direto (desde 4 de 10), então card com 4-6
// jogos abaixo da linha aparecia como melhor. Agora forte exige
// a frequência na mesma linha que o card/bilhete mostra
// (ticketLineFor); abaixo disso o jogador segue na lista do jogo
// com selo/destaque, só não é forte nem vira card — e a ordem
// dos 5, que é este mesmo sistema, acompanha.
// Exceção da linha 0,5 (ordem do usuário, 2026-12-18, depois do
// piso: a odd da 0,5 só vem boa com zeros na sequência): só na
// 0,5 o piso cai para 60% (6 de 10) e o teto sobe para 4 zeros,
// para o perfil de valor 0,5 de função inesperada com 4 zeros
// entrar rebaixado atrás das 1,5 — nas demais linhas piso de
// 70% e máximo de 3 zeros intactos, e a 0,5 sem prova de função
// inesperada continua fora.
export function isFootballBestStrong(player: ApprovedPlayer): boolean {
  if (player.doubt || player.bench) return false;
  const { line, hits, games } = ticketLineFor({
    regular: player.regular,
    valueLine: player.valueLine,
    unexpectedHalfProof: player.unexpectedHalfProof,
    sequence: player.sequence,
  });
  if (zerosInSequence(player.sequence) > footballMaxZerosForLine(line))
    return false;
  if (!meetsFootballBestFrequency(line, hits, games)) return false;
  if (line === 0.5 && !player.unexpectedHalfProof) return false;
  return (
    player.highlighted ||
    player.regular !== null ||
    (player.valueLine !== null && player.contextReason === null)
  );
}

// Faixa da linha na ordem (2026-12-18): 1,5 primeiro; depois a
// 0,5 inesperada com prova, rebaixada abaixo das 1,5; depois a
// 2,5 excepcional; por último o resto — a 0,5 de função
// esperada/secundária/desconhecida ou sem prova, que não lidera
// lista quando há 1,5 (ou 0,5 com prova, ou 2,5 excepcional)
// comparável no mesmo time/mercado. A linha lida é a mesma do
// card/bilhete (ticketLineFor), então card e lista nunca
// divergem de linha.
function footballLineTier(player: ApprovedPlayer): number {
  const { line } = ticketLineFor({
    regular: player.regular,
    valueLine: player.valueLine,
    unexpectedHalfProof: player.unexpectedHalfProof,
    sequence: player.sequence,
  });
  if (line === 1.5) return 0;
  if (line === 0.5 && player.unexpectedHalfProof) return 1;
  if (line === 2.5) return 2;
  return 3;
}

// A ordenação das Melhores dentro de um time/mercado: dúvida
// afunda (como já afundava no score, agora também contra a
// faixa de linha), faixa de linha (1,5, 0,5 inesperada com
// prova, 2,5 excepcional, resto), destaque, selo Regular, score
// de valor (que já embute função × mercado, linha, confronto
// direto, profundidade e o rebaixamento da zona 2,5) e
// frequência na linha do selo/perfil. A aba Melhores usa esta
// mesma comparação entre jogos, com o horário antes do nome.
// Situação já agiu antes: lesionado/suspenso nunca é candidato,
// dúvida/banco não têm selo/destaque nem são fortes.
export function compareFootballBest(
  a: ApprovedPlayer,
  b: ApprovedPlayer,
): number {
  const hitsRatio = (p: ApprovedPlayer) => {
    const { hits, games } = ticketLineFor({
      regular: p.regular,
      valueLine: p.valueLine,
      unexpectedHalfProof: p.unexpectedHalfProof,
      sequence: p.sequence,
    });
    return hits / Math.max(games, 1);
  };
  return (
    Number(a.doubt) - Number(b.doubt) ||
    footballLineTier(a) - footballLineTier(b) ||
    Number(b.highlighted) - Number(a.highlighted) ||
    Number(b.regular !== null) - Number(a.regular !== null) ||
    b.valueScore - a.valueScore ||
    hitsRatio(b) - hitsRatio(a)
  );
}

// Contexto do jogo para julgar os aprovados de um mercado:
// domínio, confronto direto dos dois times e boosts de resgate.
// A página do jogo (MatchDetail) e a aba Melhores
// (footballBestCards) montavam exatamente os mesmos valores, cada
// uma do seu jeito (deduplicação clean code, 2026-12-21): uma
// montagem só, para lista do jogo e Melhores nunca divergirem de
// contexto. Quem chama decide a memoização (a página usa
// useMemo por jogo; as Melhores montam uma vez por jogo do dia).
export interface FootballMatchContext {
  dominance: Dominance | null;
  confrontoByTeam: { home: Confronto; away: Confronto };
  confrontoRescueByTeam: {
    home: Map<string, number>;
    away: Map<string, number>;
  };
}

export function footballMatchContext(match: Match): FootballMatchContext {
  return {
    dominance: dominanceOf(match),
    confrontoByTeam: {
      home: tackleConfronto(match, "home"),
      away: tackleConfronto(match, "away"),
    },
    confrontoRescueByTeam: {
      home: tackleConfrontoBoosts(match, "home"),
      away: tackleConfrontoBoosts(match, "away"),
    },
  };
}

// Médias de faltas do time e do adversário, direto do contexto
// salvo de cada um (null = ainda não coletado, sem barreira).
// Era idêntica na página do jogo e nas Melhores.
export function foulRatesFor(
  match: Match,
  team: "home" | "away",
): TeamFoulRates {
  const opponent = team === "home" ? "away" : "home";
  return {
    ownCommitted: match[team].context?.foulsCommittedPerGame ?? null,
    ownSuffered: match[team].context?.foulsSufferedPerGame ?? null,
    opponentCommitted:
      match[opponent].context?.foulsCommittedPerGame ?? null,
    opponentSuffered:
      match[opponent].context?.foulsSufferedPerGame ?? null,
  };
}

// Argumentos de approvedInMarket para um time/mercado, com o
// contexto do jogo já montado: ajuste de domínio, boosts do
// confronto (só Desarmes; nos demais mercados, mapa vazio),
// faltas dos times, árbitro, formação e confirmação da
// escalação. Página do jogo e Melhores passavam exatamente
// estes valores, campo a campo.
export function footballApprovalArgs(
  match: Match,
  context: FootballMatchContext,
  team: "home" | "away",
  stat: StatKey,
) {
  return {
    stat,
    matchDate: match.date,
    players: statLines(match[team], stat),
    rawAdjustmentPct: rawContextAdjustmentPct(context.dominance, team, stat),
    confrontoBoostByName:
      stat === "tackles"
        ? new Map<string, number>(
            context.confrontoByTeam[team].pairs.map((pair) => [
              nameKey(pair.tackler.name),
              pair.boostPct,
            ]),
          )
        : new Map<string, number>(),
    confrontoRescueBoostByName:
      stat === "tackles"
        ? context.confrontoRescueByTeam[team]
        : new Map<string, number>(),
    foulRates: foulRatesFor(match, team),
    refereeYellowPerGame: match.referee?.yellowPerGame ?? null,
    formation: match[team].formation ?? null,
    lineupConfirmed: match.lineupCheckedAt !== null,
  };
}

export function approvedInMarket({
  stat,
  matchDate,
  players,
  rawAdjustmentPct,
  confrontoBoostByName,
  confrontoRescueBoostByName,
  foulRates,
  refereeYellowPerGame,
  formation,
  lineupConfirmed,
}: {
  stat: StatKey;
  // Data do jogo (YYYY-MM-DD): só decide o piso do método dos
  // escondidos em Chutes — 7 de 10 antes de 2026-12-26, 8 de 10
  // de 26/12 em diante (ordem de 2026-12-21).
  matchDate: string;
  players: PlayerLine[];
  rawAdjustmentPct: number | null;
  // Desarmes only: the Confronto direto boost (capped +30%)
  // already calculated for each tackler facing a target who is
  // dispossessed far above this match's reference, by lowercase
  // name. Empty in every other market and when the saved
  // dispossessed data does not produce a clear pair.
  confrontoBoostByName: Map<string, number>;
  // Desarmes only: every clear direct matchup's boost, including
  // matchups whose target is paired with another tackler in the
  // block. Feeds only the extra-pool rescue selection below
  // (2026-12-13); seal/highlight/ordering keep the unique pairs.
  confrontoRescueBoostByName?: Map<string, number>;
  foulRates: TeamFoulRates;
  refereeYellowPerGame: number | null;
  // Defensive-depth layer (2026-12-13, Loureiro x Amatucci + the
  // parelho refinement): this team's probable/confirmed formation
  // and whether the ~1h official-lineup check has confirmed the
  // match. The layer only acts with a formation AND the official
  // confirmation (starters/bench known), and only under a clear
  // technical difference — a balanced match and the pre-lineup
  // window keep adjustment, highlight and ordering exactly as
  // before. Each player's own adjustment is derived from the raw
  // team adjustment inside, redistributed by depth.
  formation: string | null;
  lineupConfirmed: boolean;
}): MarketApproval {
  const hidden = new Set<string>();
  // Candidates in delivered order (average order), deduplicated by
  // name: the same player can arrive twice — his own line and as
  // the embedded substitute of an unavailable starter — with the
  // same or slightly different numbers. Every variant is judged;
  // one passing variant is enough, and the substitute identification
  // survives whichever variant passes. Situação is merged across
  // variants, never lost: if any line of his says dúvida he shows
  // marked and seal-less, if any says banco (on the bench in the
  // official XI) he shows marked "Banco", also seal-less and without
  // the highlight but still in the list, and if any says
  // lesionado/suspenso he is out entirely — a second, cleaner line
  // never resurrects him.
  const order: string[] = [];
  const variants = new Map<
    string,
    {
      substituteOf: string | null;
      unavailableStarters: ApprovedPlayer["unavailableStarters"];
      doubt: boolean;
      bench: boolean;
      out: boolean;
      benchSubstitute: ApprovedPlayer["benchSubstitute"];
      lines: {
        name: string;
        position: string | null;
        formationRole: string | null;
        average: number;
        sequence: number[];
      }[];
    }
  >();
  // Banco + quem entrou no lugar (2026-12-13): a benched player's line
  // may embed his probable substitute. Since 2026-12-18 he is also
  // a candidate of his own in this market, judged only on his own
  // numbers by the same entry rule and the Melhores ordering: in
  // the five shown he appears once, with the "Provável substituto
  // de X" identification; outside them he still shows in the
  // sub-row below the benched player (one player, one showing).
  const benchSubstituteByPlayer = new Map<
    string,
    NonNullable<ApprovedPlayer["benchSubstitute"]>
  >();
  const benchSubstituteOf = new Map<string, string>();
  const addCandidate = (
    line: {
      name: string;
      position?: string | null;
      formationRole?: string | null;
      average: number;
      sequence: number[];
      unavailableReason?: "lesionado" | "suspenso" | "duvida" | "banco" | null;
    },
    substituteOf: string | null,
    unavailableStarter?: ApprovedPlayer["unavailableStarters"][number],
  ) => {
    const key = nameKey(line.name);
    let entry = variants.get(key);
    if (!entry) {
      entry = {
        substituteOf,
        unavailableStarters: [],
        doubt: false,
        bench: false,
        out: false,
        benchSubstitute: null,
        lines: [],
      };
      variants.set(key, entry);
      order.push(key);
    }
    if (entry.substituteOf === null && substituteOf !== null) {
      entry.substituteOf = substituteOf;
    }
    if (
      unavailableStarter &&
      !entry.unavailableStarters.some(
        (s) =>
          nameKey(s.name) ===
          nameKey(unavailableStarter.name),
      )
    ) {
      entry.unavailableStarters.push(unavailableStarter);
    }
    if (line.unavailableReason === "duvida") entry.doubt = true;
    if (line.unavailableReason === "banco") entry.bench = true;
    if (
      line.unavailableReason === "lesionado" ||
      line.unavailableReason === "suspenso"
    ) {
      entry.out = true;
    }
    entry.lines.push({
      name: line.name,
      position: displayPosition(line.position),
      formationRole: line.formationRole ?? null,
      average: line.average,
      sequence: line.sequence,
    });
  };
  // Fora em qualquer linha (própria ou embutida como substituto)
  // marca a entrada como fora antes de julgar variantes (revisão
  // de 2026-12-18): a linha lesionado/suspenso não vira candidata
  // e nunca chamava addCandidate, então quem também aparecia
  // limpo como substituto embutido de outro jogador entrava na
  // lista como se estivesse disponível.
  const markOut = (name: string) => {
    const key = nameKey(name);
    let entry = variants.get(key);
    if (!entry) {
      entry = {
        substituteOf: null,
        unavailableStarters: [],
        doubt: false,
        bench: false,
        out: true,
        benchSubstitute: null,
        lines: [],
      };
      variants.set(key, entry);
      order.push(key);
    } else {
      entry.out = true;
    }
  };
  for (const player of players) {
    if (
      player.unavailableReason === "lesionado" ||
      player.unavailableReason === "suspenso"
    ) {
      markOut(player.name);
    }
    if (
      player.substitute?.unavailableReason === "lesionado" ||
      player.substitute?.unavailableReason === "suspenso"
    ) {
      markOut(player.substitute.name);
    }
  }
  for (const player of players) {
    // Situação, primeira camada (2026-12-12): lesionado/suspenso —
    // or a legacy vehicle line carrying a substitute with no reason —
    // never appears as a candidate in any market; only his probable
    // substitute can, judged on his own numbers and identified as
    // such. A player in dúvida appears himself, marked, seal-less,
    // and so does a player on the bench (marked "Banco", still in
    // the list — 2026-12-13).
    const starterOut =
      player.unavailableReason === "lesionado" ||
      player.unavailableReason === "suspenso" ||
      (player.substitute != null &&
        player.unavailableReason !== "duvida" &&
        player.unavailableReason !== "banco");
    if (starterOut) {
      // Completamente zerado neste mercado não aparece nem como
      // cabeçalho do substituto nem na contagem de indisponíveis
      // ocultados (ordem do usuário, 2026-12-18): o substituto é
      // julgado pelos números dele e, se passar, entra como jogador
      // normal da lista, sem o nome do zerado no selo. Zagueiro em
      // mercado de chute idem (2026-12-18, "tira chutes que for
      // zagueiro"): sem cabeçalho, sem contagem, substituto pelos
      // números dele.
      const starterHiddenFromList =
        isAllZeroSequence(player.sequence) ||
        isCentreBackInShotMarket(stat, displayPosition(player.position));
      if (!starterHiddenFromList)
        hidden.add(nameKey(player.name));
      if (player.substitute)
        addCandidate(
          player.substitute,
          starterHiddenFromList ? null : player.name,
          starterHiddenFromList
            ? undefined
            : {
                name: player.name,
                position: displayPosition(player.position),
                average: player.average,
                sequence: player.sequence,
                reason:
                  player.unavailableReason === "lesionado" ||
                  player.unavailableReason === "suspenso"
                    ? player.unavailableReason
                    : null,
              },
        );
    } else {
      // Benched in the official XI, with who entered in his place
      // embedded in his line (2026-12-13): record the pair for the
      // sub-row / seal below. A substitute who is himself
      // lesionado/suspenso did not enter — never shown as who did.
      // Completamente zerado não aparece (2026-12-18): substituto
      // zerado não vira sub-linha nem ganha botão de bilhete, e
      // banco zerado não empresta o nome pro selo do substituto —
      // quem tem número entra pela própria linha, se passar.
      // Mais de 3 zeros também não vira sub-linha (2026-12-18,
      // mesmo corte das Melhores e das listas), salvo substituto
      // ele mesmo no banco, marcado na sub-linha, e salvo quem
      // qualifica pela exceção da linha 0,5 (4 zeros com perfil
      // de valor na 0,5, sem dúvida — a mesma entrada da lista
      // principal): a lista principal já barrava pela regra dos
      // zeros, a sub-linha era o vazamento.
      // Mesmo sistema das Melhores (2026-12-18): o substituto de
      // quem foi pro banco também é candidato próprio neste
      // mercado, julgado só pelos números dele na mesma regra de
      // entrada — se ele entrar nos 5, mostra uma vez só, com o
      // selo; se não entrar, continua na sub-linha do banco.
      // Zagueiro em mercado de chute não vira sub-linha nem
      // candidato por esta via (2026-12-18), e banco zagueiro em
      // chutes não empresta o nome pro selo do substituto, igual
      // ao banco zerado.
      const substituteHalfException =
        player.substitute &&
        player.substitute.unavailableReason !== "duvida" &&
        halfLineZerosException({
          stat,
          position: displayPosition(player.substitute.position),
          sequence: player.substitute.sequence,
          adjustedMean: averageOf(player.substitute.sequence),
          confrontoBoostPct: null,
        });
      const benchSubstitute =
        player.unavailableReason === "banco" &&
        player.substitute &&
        !isCentreBackInShotMarket(
          stat,
          displayPosition(player.substitute.position),
        ) &&
        !isAllZeroSequence(player.substitute.sequence) &&
        (!exceedsMaxZeros(player.substitute.sequence) ||
          player.substitute.unavailableReason === "banco" ||
          substituteHalfException) &&
        player.substitute.unavailableReason !== "lesionado" &&
        player.substitute.unavailableReason !== "suspenso" &&
        nameKey(player.substitute.name) !==
          nameKey(player.name)
          ? player.substitute
          : null;
      const benchHiddenFromList =
        isAllZeroSequence(player.sequence) ||
        isCentreBackInShotMarket(stat, displayPosition(player.position));
      if (benchSubstitute && !benchHiddenFromList) {
        const playerKey = nameKey(player.name);
        if (!benchSubstituteByPlayer.has(playerKey)) {
          benchSubstituteByPlayer.set(playerKey, {
            name: benchSubstitute.name,
            position: displayPosition(benchSubstitute.position),
            average: benchSubstitute.average,
            sequence: benchSubstitute.sequence,
            unavailableReason:
              benchSubstitute.unavailableReason === "duvida" ||
              benchSubstitute.unavailableReason === "banco"
                ? benchSubstitute.unavailableReason
                : null,
            benchZerosException:
              benchSubstitute.unavailableReason === "banco" &&
              exceedsMaxZeros(benchSubstitute.sequence) &&
              !substituteHalfException,
          });
        }
        const substituteKey = nameKey(benchSubstitute.name);
        if (!benchSubstituteOf.has(substituteKey)) {
          benchSubstituteOf.set(substituteKey, player.name);
        }
      }
      addCandidate(player, null);
      if (benchSubstitute) {
        addCandidate(
          benchSubstitute,
          benchHiddenFromList ? null : player.name,
        );
      }
    }
  }
  // Attach each benched player's substitute to his candidate entry,
  // and give the substitute's own entry (when he has one in this
  // market) the "Provável substituto de X" identification, unless he
  // already carries one from an unavailable starter.
  for (const [playerKey, substitute] of benchSubstituteByPlayer) {
    const entry = variants.get(playerKey);
    if (entry && entry.benchSubstitute === null) {
      entry.benchSubstitute = substitute;
    }
  }
  for (const [substituteKey, benchedName] of benchSubstituteOf) {
    const entry = variants.get(substituteKey);
    if (entry && entry.substituteOf === null) {
      entry.substituteOf = benchedName;
    }
  }
  // Situação do substituto mesclada das linhas dele (revisão de
  // 2026-12-18): a sub-linha lia só o motivo embutido na linha do
  // banco, então substituto lesionado/suspenso numa linha própria
  // do mesmo mercado voltava pela sub-linha com "+ Bilhete", e
  // dúvida/banco de linha própria não aparecia marcado. Agora:
  // fora (lesionado/suspenso) some da sub-linha; dúvida com mais
  // de 3 zeros some (dúvida não é exceção); banco com mais de 3
  // zeros fica marcado pela exceção, sem "+ Bilhete" novo.
  for (const entry of variants.values()) {
    const sub = entry.benchSubstitute;
    if (!sub) continue;
    const subEntry = variants.get(nameKey(sub.name));
    if (!subEntry) continue;
    if (subEntry.out) {
      entry.benchSubstitute = null;
    } else if (subEntry.doubt && exceedsMaxZeros(sub.sequence)) {
      entry.benchSubstitute = null;
    } else if (subEntry.doubt) {
      sub.unavailableReason = "duvida";
      sub.benchZerosException = false;
    } else if (subEntry.bench) {
      sub.unavailableReason = "banco";
      // Banco qualificado pela exceção da 0,5 não é visível só
      // pela exceção do banco: o "+ Bilhete" dele segue normal.
      sub.benchZerosException =
        exceedsMaxZeros(sub.sequence) &&
        !halfLineZerosException({
          stat,
          position: sub.position,
          sequence: sub.sequence,
          adjustedMean: averageOf(sub.sequence),
          confrontoBoostPct: null,
        });
    }
  }
  const approved: ApprovedPlayer[] = [];
  for (const key of order) {
    const entry = variants.get(key);
    if (!entry || entry.out) continue;
    // Entry gate: situação (above) + the zeros rule + the function
    // matrix. Among the variants that pass, the best one shows:
    // highlighted first, then Regular seal, then value score —
    // the substitute identification and the merged situação
    // survive whichever variant wins. Dúvida and banco never earn
    // the seal and never highlight.
    // Exceção do banco no corte de 3 zeros (ordem do usuário,
    // 2026-12-18, "aplica no futebol" como na NBA): quem está
    // marcado "Banco" com mais de 3 zeros não some pela regra dos
    // zeros — continua na lista marcado, sem selo nem destaque,
    // e a sub-linha de quem entrou no lugar dele continua junto
    // (inclusive substituto ele mesmo no banco com mais de 3
    // zeros, marcado na sub-linha). A exceção é só do corte de
    // zeros: matriz função × mercado, ordem das Melhores e os 5
    // exibidos seguem como estavam, completamente zerado sai
    // mesmo no banco e dúvida com mais de 3 zeros sai (dúvida
    // não é exceção, mesmo se outra linha dele disser banco).
    // Só exibição: o dado salvo fica.
    let best: ApprovedPlayer | null = null;
    let hasNormalVariant = false;
    for (const line of entry.lines) {
      // Completamente zerado não aparece (ordem do usuário,
      // 2026-12-18) — a regra dos zeros já barrava, a checagem
      // explícita mantém a ordem valendo se aquela regra mudar.
      if (isAllZeroSequence(line.sequence)) continue;
      // Defensive depth (2026-12-13): only after the official
      // lineup confirmation, with a collected formation — before
      // that, and in a balanced match, depth is null / the raw
      // adjustment passes through untouched, so adjustment,
      // highlight and ordering are exactly as before.
      const depth = lineupConfirmed
        ? defensiveDepthOf({
            position: line.position,
            formationRole: line.formationRole,
            formation,
          })
        : null;
      const playerRawPct = playerRawAdjustmentPct({
        stat,
        depth,
        rawAdjustmentPct,
      });
      const adjustmentPct =
        playerRawPct !== null && Math.abs(playerRawPct) >= 3
          ? playerRawPct
          : null;
      const confrontoBoostPct = confrontoBoostByName.get(key) ?? null;
      const sequenceMean = averageOf(line.sequence);
      const adjustedMean =
        adjustmentPct !== null
          ? sequenceMean * (1 + adjustmentPct / 100)
          : sequenceMean;
      // Exceção da linha 0,5 (2026-12-18, ver
      // halfLineZerosException): 4 zeros com perfil de valor na
      // 0,5 entra na lista mesmo sem a prova forte de 8 de 10 da
      // matriz função × mercado — a prova dele é o perfil (6 de
      // 10, média baixa, função inesperada). Dúvida não entra
      // pela exceção; banco qualificado pela exceção não é mais
      // visível só pela exceção do banco.
      const halfException =
        !entry.doubt &&
        halfLineZerosException({
          stat,
          position: line.position,
          sequence: line.sequence,
          adjustedMean,
          confrontoBoostPct,
        });
      const benchZerosException =
        entry.bench &&
        !entry.doubt &&
        exceedsMaxZeros(line.sequence) &&
        !halfException;
      if (
        !passesZerosRule(line.sequence) &&
        !benchZerosException &&
        !halfException
      )
        continue;
      if (
        !passesFunctionMatrix(stat, line.position, line.sequence, matchDate) &&
        !halfException
      )
        continue;
      if (passesZerosRule(line.sequence) || halfException)
        hasNormalVariant = true;
      const profile = regularProfile(line.sequence, adjustmentPct);
      // Confronto direto claro fora do par único do bloco (boost
      // de resgate, 2026-12-13) continua empurrando o jogador na
      // ordem — agora dentro do mesmo score das Melhores, sem
      // mudar selo/destaque (que leem só o par único acima).
      const rescueBoostPct =
        confrontoRescueBoostByName?.get(key) ?? null;
      const scoreConfrontoBoostPct =
        rescueBoostPct !== null && rescueBoostPct >= 10
          ? Math.max(confrontoBoostPct ?? 0, rescueBoostPct)
          : confrontoBoostPct;
      const blocked = profile
        ? contextBlockReason({
            stat,
            position: line.position,
            regular: profile,
            strongProof: hasStrongProof(line.sequence),
            rawAdjustmentPct,
            confrontoFavourable: confrontoBoostPct !== null,
            foulRates,
            refereeYellowPerGame,
          })
        : null;
      const seal =
        profile && !blocked && !entry.doubt && !entry.bench ? profile : null;
      const contextReason = profile && blocked ? blocked : null;
      // Destaque de valor (see ApprovedPlayer.highlighted): the
      // value profile, the confronto context calculated, the
      // script balanced or against this market inside the window
      // (raw adjustment at most +15% — above that is the obvious
      // script already priced; against the market down to the
      // −10% floor ordered 2026-12-17 — below that the context
      // against is too strong, Tah −15% and Akanji −16% via
      // confronto included, so the floor binds every path the
      // value profile can take),
      // available with no dúvida and not on the bench, and no
      // foul-rate/referee trap.
      // The seal is not required and does not substitute for any
      // of these.
      const value = valueProfileFor({
        stat,
        position: line.position,
        sequence: line.sequence,
        adjustedMean,
        confrontoBoostPct,
      });
      const highlighted =
        value !== null &&
        !entry.doubt &&
        !entry.bench &&
        rawAdjustmentPct !== null &&
        rawAdjustmentPct <= 15 &&
        rawAdjustmentPct >= -10 &&
        !highlightBarredByRates({
          stat,
          hits: value.hits,
          foulRates,
          refereeYellowPerGame,
        }) &&
        // Profundidade (2026-12-13): the protected central of a
        // back three takes no highlight on the unexpected crossing
        // alone under a clear technical difference — the tackles
        // happen in front of him (Loureiro). Stronger proof (clear
        // confronto target, exceptional frequency) releases him; a
        // balanced match never bars him here.
        !highlightBarredByDepth({
          stat,
          depth,
          rawAdjustmentPct,
          confrontoBoostPct,
          valueHits: value.hits,
          valueGames: value.games,
        });
      // formationRole stays on the internal line (defensiveDepthOf
      // above reads it); the approved player exposed to the screen
      // does not carry it — nothing renders or reads it there.
      const { formationRole: _formationRole, ...lineShown } = line;
      const candidate: ApprovedPlayer = {
        ...lineShown,
        adjustmentPct,
        regular: seal,
        contextReason,
        substituteOf: entry.substituteOf,
        unavailableStarters: entry.unavailableStarters,
        doubt: entry.doubt,
        bench: entry.bench,
        benchZerosException,
        benchSubstitute: entry.benchSubstitute,
        valueScore: valueScoreFor({
          stat,
          position: line.position,
          adjustedMean,
          profile: value,
          highlighted,
          seal,
          doubt: entry.doubt,
          contextReason,
          rawAdjustmentPct,
          confrontoBoostPct: scoreConfrontoBoostPct,
          depthScore: depthOrderScore({ stat, depth, rawAdjustmentPct }),
        }),
        highlighted,
        valueLine: value?.line ?? null,
        // 0,5 inesperada com prova (2026-12-18): função
        // verdadeiramente inesperada neste mercado (ponta
        // desarmando uma vez segue quase esperado, como no
        // perfil de valor) e prova na sequência — perfil de
        // valor na 0,5 ou a barra de prova forte do cruzamento
        // inesperado (8 de 10 na 0,5).
        unexpectedHalfProof:
          valueFunction(stat, line.position) === "inesperada" &&
          !(stat === "tackles" && positionBand(line.position) === "ponta") &&
          (value?.line === 0.5 || hasStrongProof(line.sequence)),
      };
      // Entre variantes do mesmo jogador vale a mesma ordenação
      // das Melhores/listas (faixa de linha incluída), para a
      // variante mostrada ser a que a ordem escolheria.
      if (best === null || compareFootballBest(candidate, best) < 0) {
        best = candidate;
      }
    }
    // "Só pela exceção" é literal: se outra variante do mesmo
    // jogador passava na regra normal (zeros + matriz) ou pela
    // exceção da linha 0,5, ele estaria na lista sem a exceção
    // do banco e a linha não é só da exceção — o "+ Bilhete"
    // dele segue normal.
    if (best && hasNormalVariant) best.benchZerosException = false;
    if (best) approved.push(best);
  }
  // Os 5 melhores pelo mesmo sistema das Melhores (ordem do
  // usuário, 2026-12-18): todos os aprovados salvos deste
  // time/mercado — até 8 em desarmes/faltas e, desde a ordem do
  // caso Kaiki no mesmo dia, até 8 também em chutes, chutes de
  // fora da área e chutes a gol, como a coleta futura salva
  // (jogos já salvos com 5 nos chutes seguem com 5 até a próxima
  // coleta) — são ordenados primeiro pelos fortes
  // (quem entraria nas Melhores neste mercado) e, dentro de cada
  // grupo, pela ordenação das Melhores (compareFootballBest —
  // faixa de linha primeiro desde 2026-12-18: 1,5 principal,
  // 0,5 só inesperada com prova e rebaixada, 2,5 excepcional
  // abaixo das duas, 0,5 esperada por último).
  // A página do jogo mostra os 5 primeiros; a aba Melhores lê os
  // fortes da lista inteira (bestCandidates). Antes os 5 eram os
  // de maior média, com resgate de 6º–8º só por confronto direto
  // claro ou contexto forte (2026-12-13, caso João Mário): o
  // confronto direto continua contando, dentro do score de valor
  // (inclusive o boost fora do par único, acima), e o contexto
  // continua contando no selo, no destaque e no score — o que
  // sai é a média como porta dos 5. Dúvida/banco seguem na lista
  // marcados quando estão entre os 5, sem selo nem destaque, e
  // nunca são fortes; lesionado/suspenso nunca é candidato e o
  // substituto só entra pelos próprios números, sem duplicar.
  const bestCandidates = [...approved].sort(
    (a, b) =>
      Number(isFootballBestStrong(b)) - Number(isFootballBestStrong(a)) ||
      compareFootballBest(a, b) ||
      a.name.localeCompare(b.name),
  );
  const shown = bestCandidates.slice(0, 5);
  // A benched player's substitute who already holds his own shown
  // line in this market shows only there, with the "Provável
  // substituto de X" seal — drop the sub-row under the benched
  // player so he never appears twice (2026-12-13).
  const shownNames = new Set(shown.map((p) => nameKey(p.name)));
  for (const player of shown) {
    if (
      player.benchSubstitute &&
      shownNames.has(nameKey(player.benchSubstitute.name))
    ) {
      player.benchSubstitute = null;
    }
  }
  // An unavailable starter who heads his substitute's shown row is on
  // screen, not hidden — the note under the table counts only the
  // ones whose substitute did not pass (or was cut from the five).
  const shownUnavailable = new Set(
    shown.flatMap((p) =>
      p.unavailableStarters.map((s) => nameKey(s.name)),
    ),
  );
  return {
    approved: shown,
    bestCandidates,
    hiddenUnavailable: [...hidden].filter((name) => !shownUnavailable.has(name))
      .length,
  };
}

// ---------------------------------------------------------------------
// Bilhete do usuário (user request, 2026-12-17: "Ao invés de você
// criar os top 12 pra bingo, deixe que o usuário faça isso, ele
// selecionar o jogador e esse jogador selecionado vai aparecer
// semelhante a um bilhete de aposta, que fica na parte de baixo"):
// não há mais seleção automática — quem monta o bingo é o usuário,
// tocando em "+ Bilhete" no jogador, no mercado aberto. A linha que
// entra no bilhete — e a linha do card nas Melhores, a mesma
// leitura — segue a prioridade de linha de 2026-12-18 ("prioriza
// 1,5 e rebaixa 0,5", porque na maioria das linhas 0,5 a odd é
// baixa e nem compensa): a 1,5 é a linha principal, venha ela do
// selo Regular ou do perfil de valor; sem 1,5, a 0,5 válida —
// perfil nela (já é só função inesperada com prova) ou selo nela
// com prova (unexpectedHalfProof) — vem antes da 2,5 excepcional,
// que só é a linha escolhida quando não há 1,5 nem 0,5 válida;
// senão vale a linha do perfil, a do selo, ou a 0,5/1,5 que a
// sequência bate mais. No bilhete o usuário pode subir/descer a
// linha de 0,5 em 0,5.
export function ticketLineFor(player: {
  regular: Regular | null;
  valueLine?: number | null;
  unexpectedHalfProof?: boolean;
  sequence: number[];
}): { line: number; hits: number; games: number } {
  const games = player.sequence.length;
  const hitsOn = (line: number) => hitsOnLine(player.sequence, line);
  // Linha principal 1,5 (2026-12-18): selo ou perfil nela manda,
  // mesmo que o outro leia 0,5 ou a 2,5 excepcional.
  if (player.regular?.line === 1.5) return player.regular;
  if (player.valueLine === 1.5) {
    return { line: 1.5, hits: hitsOn(1.5), games };
  }
  // 0,5 válida antes da 2,5 excepcional rebaixada: perfil na 0,5
  // ou selo na 0,5 de função inesperada com prova. Selo 0,5 sem
  // prova (função esperada) não segura a 2,5 excepcional do
  // perfil — aquela 0,5 é justamente a odd baixa cortada.
  if (
    player.valueLine === 0.5 ||
    (player.regular?.line === 0.5 && player.unexpectedHalfProof)
  ) {
    return { line: 0.5, hits: hitsOn(0.5), games };
  }
  if (player.valueLine != null) {
    return { line: player.valueLine, hits: hitsOn(player.valueLine), games };
  }
  if (player.regular) return player.regular;
  const hits05 = hitsOn(0.5);
  const hits15 = hitsOn(1.5);
  return hits15 / Math.max(games, 1) >= 0.6
    ? { line: 1.5, hits: hits15, games }
    : { line: 0.5, hits: hits05, games };
}

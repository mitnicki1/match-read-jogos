import { nameKey } from "../../../server/src/shared";
import { averageOf, hitsOnLine } from "../algorithms/core";
import { type Match, type Regular, type StatKey, statLines, ticketLineFor, visibleStats } from "../algorithms/football";
import { type NbaBestMarketKey, type NbaMatch, type NbaPlayer, type NbaSide, nbaBestSequence } from "../algorithms/nba";
import { type Sport, teamKey } from "../utilidades/texto-e-datas";

export const TICKET_KEY = "jogos-bilhete";
export const TICKET_REVISION_KEY = "jogos-bilhete-revisao";

// Bilhete do usuário (user request, 2026-12-17): nada de top 12
// pronto — o usuário toca em "+ Bilhete" no jogador, no mercado
// aberto, e ele entra no bilhete, como um bilhete de aposta.
// O bilhete só aparece quando o usuário clica em "Bilhete" no
// topo (2026-12-18: nada de barra fixa embaixo à mostra); aberto,
// ele mostra os
// selecionados. A seleção fica salva no aparelho (como favoritos e
// tema) e sincroniza sozinha com o servidor a cada mexida e ao
// abrir (2026-12-20, aviso do bilhete: quando a escalação oficial
// sair, ele recebe no chat quem do bilhete é titular, banco ou fora
// — sem copiar bilhete nem confirmar nada). Guarda uma foto da
// perna (jogador, time, jogo, mercado,
// linha, média e sequência); a situação (banco, dúvida, lesionado,
// suspenso) e o x/10 são relidos dos jogos salvos a cada abertura,
// então quando a escalação oficial marca banco/indisponível, o
// bilhete sinaliza na hora, sem apagar a seleção do usuário.
//
// NBA no bilhete (2026-12-18, junto do Menos de): jogador da NBA
// entra do mesmo jeito, no mercado, lado (Mais de/Menos de) e linha
// abertos na página do jogo. Pernas antigas de futebol não trazem
// `sport`/`side` e continuam valendo como futebol, Mais de.
export interface TicketPick {
  id: string;
  // Ausente = futebol (pernas salvas antes da NBA entrar).
  sport?: Sport;
  // Ausente = "over" (Mais de). Na NBA, o lado escolhido na página.
  side?: NbaSide;
  matchId: number;
  date: string;
  kickoff: string;
  league: string;
  homeTeam: string;
  awayTeam: string;
  team: "home" | "away";
  teamName: string;
  playerName: string;
  position: string | null;
  stat: StatKey | NbaBestMarketKey;
  statLabel: string;
  line: number;
  average: number;
  sequence: number[];
}

export function ticketSideLabel(pick: TicketPick): string {
  return pick.side === "under" ? "Menos de" : "Mais de";
}

// Quantas vezes a sequência bateu a linha no lado da perna
// (hitsOnLine do núcleo comum; lado ausente = Mais de).

export function ticketPickId(
  match: Match,
  team: "home" | "away",
  playerName: string,
  stat: StatKey,
): string {
  return `${match.date}|${teamKey(match.homeTeam)}|${teamKey(match.awayTeam)}|${team}|${nameKey(playerName)}|${stat}`;
}

export function makeTicketPick(
  match: Match,
  team: "home" | "away",
  teamName: string,
  stat: StatKey,
  statLabel: string,
  player: {
    name: string;
    position: string | null;
    average: number;
    sequence: number[];
    regular?: Regular | null;
    valueLine?: number | null;
    unexpectedHalfProof?: boolean;
  },
): TicketPick {
  const { line } = ticketLineFor({
    regular: player.regular ?? null,
    valueLine: player.valueLine ?? null,
    unexpectedHalfProof: player.unexpectedHalfProof,
    sequence: player.sequence,
  });
  return {
    id: ticketPickId(match, team, player.name, stat),
    matchId: match.id,
    date: match.date,
    kickoff: match.kickoff,
    league: match.league,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    team,
    teamName,
    playerName: player.name,
    position: player.position,
    stat,
    statLabel,
    line,
    average: player.average,
    sequence: player.sequence,
  };
}

// Perna da NBA: o id carrega esporte, mercado e lado, então Mais de
// e Menos de do mesmo jogador/mercado são pernas distintas. A linha
// é a aberta na página do jogo (o usuário ajusta no bilhete depois).
export function nbaTicketPickId(
  match: NbaMatch,
  team: "home" | "away",
  playerName: string,
  stat: NbaBestMarketKey,
  side: NbaSide,
): string {
  return `nba|${match.date}|${teamKey(match.homeTeam)}|${teamKey(match.awayTeam)}|${team}|${nameKey(playerName)}|${stat}|${side}`;
}

export function makeNbaTicketPick(
  match: NbaMatch,
  team: "home" | "away",
  teamName: string,
  stat: NbaBestMarketKey,
  statLabel: string,
  side: NbaSide,
  line: number,
  player: { name: string; position: string | null; sequence: number[] },
): TicketPick {
  const sequence = player.sequence;
  return {
    id: nbaTicketPickId(match, team, player.name, stat, side),
    sport: "nba",
    side,
    matchId: match.id,
    date: match.date,
    kickoff: match.kickoff,
    league: "NBA",
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    team,
    teamName,
    playerName: player.name,
    position: player.position,
    stat,
    statLabel,
    line,
    average: averageOf(sequence),
    sequence,
  };
}

export function loadTicket(): TicketPick[] {
  try {
    const raw = window.localStorage.getItem(TICKET_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (pick): pick is TicketPick =>
        typeof pick === "object" &&
        pick !== null &&
        typeof (pick as TicketPick).id === "string" &&
        typeof (pick as TicketPick).playerName === "string" &&
        typeof (pick as TicketPick).line === "number" &&
        Array.isArray((pick as TicketPick).sequence),
    );
  } catch {
    return [];
  }
}


// Forma sincronizada da perna (servidor): esporte e lado sempre
// explícitos, posição null quando ausente. A comparação de
// sincronização usa esta forma dos dois lados.
export function ticketPickForSync(pick: TicketPick) {
  return {
    id: pick.id,
    sport: pick.sport ?? ("futebol" as const),
    side: pick.side ?? ("over" as const),
    matchId: pick.matchId,
    date: pick.date,
    kickoff: pick.kickoff,
    league: pick.league,
    homeTeam: pick.homeTeam,
    awayTeam: pick.awayTeam,
    team: pick.team,
    teamName: pick.teamName,
    playerName: pick.playerName,
    position: pick.position ?? null,
    stat: pick.stat,
    statLabel: pick.statLabel,
    line: pick.line,
    average: pick.average,
    sequence: pick.sequence,
  };
}

export function ticketPicksJson(picks: TicketPick[]): string {
  return JSON.stringify(picks.map(ticketPickForSync));
}

export function loadTicketRevision(): number | null {
  try {
    const raw = window.localStorage.getItem(TICKET_REVISION_KEY);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

// A situação atual de uma perna, relida dos jogos salvos: banco,
// dúvida, lesionado ou suspenso, jogador que saiu da lista atual, ou
// jogo que já saiu da lista. Null = tudo certo (ou jogos ainda
// carregando, sem sinalizar no escuro). O x/10 é recalculado da
// sequência atual, na linha e no lado da perna.
export type TicketAlert = { label: string; hard: boolean };

export function ticketAlertOf(
  reasons: Set<string>,
  found: boolean,
): TicketAlert | null {
  return reasons.has("lesionado")
    ? { label: "Lesionado", hard: true }
    : reasons.has("suspenso")
      ? { label: "Suspenso", hard: true }
      : reasons.has("indisponivel")
        ? { label: "Indisponível", hard: true }
        : reasons.has("banco")
          ? { label: "Banco", hard: true }
          : reasons.has("duvida")
            ? { label: "Dúvida", hard: false }
            : !found
              ? { label: "Fora da lista atual", hard: false }
              : null;
}

export function resolveTicketPick(
  pick: TicketPick,
  matches: Match[],
  loaded: boolean,
  nbaMatches: NbaMatch[],
  nbaLoaded: boolean,
): {
  alert: TicketAlert | null;
  hits: number;
  games: number;
  matchId: number | null;
} {
  const fallback = {
    hits: hitsOnLine(pick.sequence, pick.line, pick.side),
    games: pick.sequence.length,
  };
  const name = nameKey(pick.playerName);
  const sameGame = (m: { date: string; homeTeam: string; awayTeam: string }) =>
    m.date === pick.date &&
    teamKey(m.homeTeam) === teamKey(pick.homeTeam) &&
    teamKey(m.awayTeam) === teamKey(pick.awayTeam);

  if (pick.sport === "nba") {
    if (!nbaLoaded) return { alert: null, ...fallback, matchId: null };
    const match =
      nbaMatches.find((m) => m.id === pick.matchId) ??
      nbaMatches.find(sameGame) ??
      null;
    if (!match)
      return {
        alert: { label: "Jogo fora da lista", hard: false },
        ...fallback,
        matchId: null,
      };
    const reasons = new Set<string>();
    let found = false;
    let sequence: number[] | null = null;
    const stat = pick.stat as NbaBestMarketKey;
    const visit = (
      player: {
        name: string;
        stats: NbaPlayer["stats"];
        unavailableReason?: string | null;
        substitute?: {
          name: string;
          stats: NbaPlayer["stats"];
        } | null;
      },
      isSubstitute: boolean,
    ) => {
      if (nameKey(player.name) === name) {
        found = true;
        if (player.unavailableReason) reasons.add(player.unavailableReason);
        else if (!isSubstitute && player.substitute)
          reasons.add("indisponivel");
        if (sequence === null || !isSubstitute)
          // Pt+Reb não tem sequência própria salva: relê somando
          // pontos + rebotes alinhados do jogo salvo atual
          // (nbaBestSequence), como o card foi montado.
          sequence = nbaBestSequence(player.stats, stat) ?? sequence;
      }
      if (player.substitute) visit(player.substitute, true);
    };
    for (const player of match[pick.team].players) visit(player, false);
    const seq = sequence ?? pick.sequence;
    // Menos de de Assistências/Rebotes voltou nas Melhores
    // (2026-12-19) e faltas pessoais/lances livres convertidos
    // entraram só lá, como o Pt+Reb em 2026-12-20: perna nesses
    // mercados/lados é válida no bilhete, sem sinalização — a
    // sequência é relida do jogo salvo quando presente (mercado
    // novo ainda sem sequência neste jogo mantém a foto da
    // perna; no Pt+Reb a releitura soma pontos + rebotes).
    return {
      alert: ticketAlertOf(reasons, found),
      hits: hitsOnLine(seq, pick.line, pick.side),
      games: seq.length,
      matchId: match.id,
    };
  }

  if (!loaded) return { alert: null, ...fallback, matchId: null };
  const match =
    matches.find((m) => m.id === pick.matchId) ??
    matches.find(sameGame) ??
    null;
  if (!match)
    return {
      alert: { label: "Jogo fora da lista", hard: false },
      ...fallback,
      matchId: null,
    };
  const reasons = new Set<string>();
  let found = false;
  let sequence: number[] | null = null;
  // Perna salva num mercado que o campeonato não mostra mais (ex.:
  // faltas/chutes de fora na Super League Grécia desde 2026-12-18):
  // ela fica no
  // bilhete — nada sai sozinho — mas sinalizada como fora da lista
  // atual, com o texto que já existe, porque não dá mais para
  // selecionar nem conferir esse mercado nesse campeonato.
  const marketHidden = !visibleStats(match.league).some(
    (s) => s.key === pick.stat,
  );
  for (const s of visibleStats(match.league)) {
    for (const line of statLines(match[pick.team], s.key)) {
      if (nameKey(line.name) === name) {
        found = true;
        if (line.unavailableReason) reasons.add(line.unavailableReason);
        else if (line.substitute) reasons.add("indisponivel");
        if (s.key === pick.stat) sequence = line.sequence;
      }
      const sub = line.substitute;
      if (sub && nameKey(sub.name) === name) {
        found = true;
        if (sub.unavailableReason) reasons.add(sub.unavailableReason);
        if (s.key === pick.stat && sequence === null) sequence = sub.sequence;
      }
    }
  }
  const seq = sequence ?? pick.sequence;
  return {
    alert: marketHidden
      ? { label: "Fora da lista atual", hard: false }
      : ticketAlertOf(reasons, found),
    hits: hitsOnLine(seq, pick.line, pick.side),
    games: seq.length,
    matchId: match.id,
  };
}

// Controles do bilhete dentro da página do jogo: saber se o jogador
// (naquele mercado) já está no bilhete e alternar a seleção.
export interface TicketControls {
  statLabel: string;
  isSelected: (playerName: string) => boolean;
  toggle: (player: {
    name: string;
    position: string | null;
    average: number;
    sequence: number[];
    regular?: Regular | null;
    valueLine?: number | null;
    unexpectedHalfProof?: boolean;
  }) => void;
}

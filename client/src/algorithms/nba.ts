// Camada 3 — algoritmo da NBA (separação futebol/NBA, ordem do
// usuário via Sophie, 2026-12-17; modelo "NBA Linha 6" aprovado e
// aplicado no app real). Os sete mercados com linha/atalhos do
// protótipo e a ordenação por hits x/10 na linha escolhida, média
// desempatando — sem selo Regular, sem destaque e sem nenhuma regra
// do futebol (função × mercado, regra dos zeros, domínio, confronto
// direto não existem aqui). Do núcleo comum (./core.ts) vem a situação.
//
// Mais de / Menos de (Over/Under, pedido do usuário em 2026-12-18):
// os dois lados leem a MESMA sequência salva de cada jogador
// (últimos 10, recente primeiro, com minutos alinhados) — nenhum
// dado novo precisa ser coletado para o Under existir. No Mais de,
// hit é ficar acima da linha; no Menos de, hit é ficar abaixo.
// Como toda linha é ,5, não há push: hits dos dois lados somam os
// jogos da sequência.
//
// Mesmo sistema da aba Melhores na lista do jogo (ordem do
// usuário, 2026-12-18): os 5 primeiros de cada time/mercado são
// os 5 melhores pelo critério das Melhores aplicado à linha e ao
// lado escolhidos — situação primeiro (lesionado/suspenso fora da
// pauta, pinado no topo; dúvida/banco marcados e rebaixados),
// participação de verdade (minutos médios e média mínima no
// mercado), frequência na linha, margem normalizada (linha perto
// da média vale mais que linha longe) e escala da média. Quem
// cumpre tudo isso na linha escolhida (o perfil que viraria card
// nas Melhores) vem primeiro; o resto preenche a pauta na mesma
// ordem, sem ninguém sumir por elegibilidade — só o
// completamente zerado some. A lista continua inteira abaixo dos
// 5, como no modelo aprovado; o que muda é quem são os 5
// primeiros e a ordem. No Menos de a ordenação NÃO espelha
// (correção de 2026-12-18, "nossa função de under tá mal
// configurada"): sem piso de participação e com desempate por
// menor média, o líder era sempre 10/10 de fim de banco com média
// perto de zero. O Menos de mantém a elegibilidade interna dele
// (ver nbaRankedPlayers): quem não tem participação perde o
// equivalente a 2 hits na ordem (dúvida/banco, mais 1) e o
// desempate prefere média logo abaixo da linha — demérito
// limitado, não bloco: estrela com 0/10 não passa na frente de
// quem fez 10/10.
//
// Completamente zerado no mercado não aparece (ordem do usuário,
// 2026-12-18): sequência toda zero some da pauta, do card de
// indisponível/substituto, das Melhores e da seleção pro bilhete,
// nos dois lados — no Menos de ele seria 10/10 trivial. Só
// exibição: o dado salvo fica e os outros mercados dele seguem
// aparecendo (isAllZeroSequence, no núcleo comum).
//
// Máximo de 3 zeros na pauta (ordem do usuário, 2026-12-18): o
// corte nasceu na aba Melhores e, no mesmo dia, o usuário viu
// jogador com 4 zeros na lista do jogo — era aqui: a pauta da NBA
// mostrava todo mundo (só o completamente zerado sumia), então
// 4+ zeros apareciam em qualquer mercado. Agora sequência com
// mais de 3 zeros neste mercado sai da pauta, nos dois lados,
// como nas Melhores. Exceção só para situação marcada que
// precisa continuar visível: indisponível pinado no topo (fora
// da pauta) e banco, marcado na pauta. Dúvida com mais de 3
// zeros sai, como já saía no futebol. Só exibição, por mercado:
// onde ele tem no máximo 3 zeros continua aparecendo.
//
// Regras próprias futuras da NBA entram NESTE módulo, quando forem
// decididas (decisão do usuário em 2026-12-17, delegada à Sophie:
// núcleo comum + um algoritmo por esporte): minutos/rotação no
// lugar de "só titular", ritmo do jogo, descanso/back-to-back,
// risco de blowout (titulares poupados no fim) e uso sem o astro
// (quem absorve os arremessos quando a estrela falta).
//
// Camada minutos/rotação ATIVA no cálculo interno (ordem do usuário
// via Sophie, 2026-12-17, algoritmo-nba.md camada 2): cada jogador
// carrega os minutos dos mesmos jogos da sequência (alinhados
// índice a índice, coletados da ESPN junto com as estatísticas ou
// preenchidos pelo backfill com alinhamento exato) e
// nbaMinutesReading calcula média, tendência, estabilidade, papel
// na rotação e jogos de minutos atípicos. É leitura interna: sem
// selo/destaque novo e sem texto na tela; na ordenação visível ela
// só entra como piso de participação do Menos de (correção de
// 2026-12-18, ver nbaRankedPlayers) — o Mais de segue hits na
// linha, média desempatando. Ritmo, descanso/back-to-back,
// blowout e uso sem o astro seguem só documentados.

import type { api, ApiResponse } from "../api";
import {
  averageOf,
  exceedsMaxZeros,
  isAllZeroSequence,
  isOutSituation,
  sequenceStats,
  type LineSide,
} from "./core";
import { kickoffMinutesOf, nameKey } from "../../../server/src/shared";

type NbaMatchList = ApiResponse<typeof api, "listNbaMatches">;
export type NbaMatch = NbaMatchList["matches"][number];
export type NbaPlayer = NbaMatch["home"]["players"][number];

// Mercados da PÁGINA DO JOGO (os sete do protótipo NBA Linha 6).
export type NbaMarketKey =
  | "points"
  | "assists"
  | "rebounds"
  | "threeAttempts"
  | "twoAttempts"
  | "threeMade"
  | "twoMade";

// Mercados só da aba Melhores (ordem do usuário, 2026-12-19, com
// correção de escopo no mesmo dia: "é mercado NBA na aba Melhores.
// Não precisa mexer listas página jogo"): faltas pessoais e lances
// livres convertidos entram nas Melhores (cards + filtro de
// mercado/jogo) e NÃO viram botão na página do jogo. As sequências
// são coletadas da ESPN junto das demais (mesmos jogos, alinhadas
// índice a índice) e ficam opcionais no payload: jogo salvo antes
// desta coleta, sem a sequência, simplesmente não monta card
// nesses mercados até o backfill/refresh preencher.
//
// Pt+Reb (pontos + rebotes) entrou nas Melhores em 2026-12-20
// (ordem do usuário: "Manda adicionar nos melhores os pt+Reb
// nba"), também só lá — página do jogo e futebol intocados. É o
// primeiro mercado combinado: não tem sequência própria salva nem
// coleta nova, porque pontos e rebotes já vêm dos mesmos jogos,
// alinhados índice a índice (um jogo por índice em todos os
// mercados, coleta ESPN); a sequência do Pt+Reb é a soma jogo a
// jogo das duas (nbaBestSequence abaixo). Se as duas sequências
// salvas não tiverem o mesmo comprimento, o alinhamento não é
// confiável e o jogador simplesmente não monta card neste
// mercado — nada é estimado nem completado.
export type NbaBestOnlyMarketKey =
  | "personalFouls"
  | "freeThrowsMade"
  | "pointsRebounds";
export type NbaBestMarketKey = NbaMarketKey | NbaBestOnlyMarketKey;

// Lado da linha: "over" = Mais de, "under" = Menos de.
export type NbaSide = LineSide;

// Sem Menos de em Assistências e Rebotes NA PÁGINA DO JOGO (ordem
// do usuário, 2026-12-18: "Do mercado de NBA, pode tirar under
// assistência e under rebotes, não tem"): nesses dois mercados o
// seletor da página só oferece o Mais de (e trocar para eles
// estando em Menos de volta para Mais de). Correção de escopo de
// 2026-12-19: o Menos de de Assistências/Rebotes VOLTOU só na aba
// Melhores ("é mercado NBA na aba Melhores. Não precisa mexer
// listas página jogo") — lá os dois lados valem em todos os
// mercados das Melhores (best.ts itera ["over", "under"]), e
// o bilhete aceita a perna vinda do card. A página do jogo não
// mudou. Só exibição/seleção: a sequência salva de
// assistências/rebotes continua coletada e lida nos dois lados
// das Melhores.
export function nbaSidesForMarket(marketKey: NbaMarketKey): NbaSide[] {
  return marketKey === "assists" || marketKey === "rebounds"
    ? ["over"]
    : ["over", "under"];
}

export function nbaSideAvailable(
  marketKey: NbaMarketKey,
  side: NbaSide,
): boolean {
  return nbaSidesForMarket(marketKey).includes(side);
}

// Mercados e linhas/atalhos exatamente como no protótipo, nome
// completo no botão (Pontos, Assistências, Rebotes, Tentativas de
// 3, Tentativas de 2, 3 convertidos, 2 convertidos).
export const NBA_MARKETS: {
  key: NbaMarketKey;
  label: string;
  line: number;
  quick: number[];
}[] = [
  { key: "points", label: "Pontos", line: 24.5, quick: [14.5, 19.5, 24.5, 29.5] },
  { key: "assists", label: "Assistências", line: 5.5, quick: [3.5, 5.5, 7.5, 9.5] },
  { key: "rebounds", label: "Rebotes", line: 7.5, quick: [4.5, 7.5, 9.5, 11.5] },
  { key: "threeAttempts", label: "Tentativas de 3", line: 5.5, quick: [3.5, 5.5, 7.5, 9.5] },
  { key: "twoAttempts", label: "Tentativas de 2", line: 9.5, quick: [6.5, 9.5, 12.5, 15.5] },
  { key: "threeMade", label: "3 convertidos", line: 2.5, quick: [0.5, 1.5, 2.5, 3.5] },
  { key: "twoMade", label: "2 convertidos", line: 5.5, quick: [3.5, 5.5, 7.5, 9.5] },
];

// Mercados da aba Melhores, na ordem dos chips do filtro: os sete
// da página do jogo mais faltas pessoais e lances livres
// convertidos (2026-12-19, só nas Melhores — a página do jogo
// segue com os sete acima) e Pt+Reb (2026-12-20, idem; no card e
// no bilhete o nome sai por extenso, "Pontos + rebotes", e o chip
// do filtro usa o rótulo curto "Pt+Reb", como o usuário chamou).
// "Lances livres" é o convertido (free throws made da ESPN), não
// a tentativa.
export const NBA_BEST_MARKETS: { key: NbaBestMarketKey; label: string }[] = [
  ...NBA_MARKETS.map((m) => ({ key: m.key, label: m.label })),
  { key: "personalFouls", label: "Faltas pessoais" },
  { key: "freeThrowsMade", label: "Lances livres convertidos" },
  { key: "pointsRebounds", label: "Pontos + rebotes" },
];

// A sequência de um mercado das Melhores a partir das sequências
// salvas do jogador: nos mercados simples é a própria sequência
// salva (undefined quando o jogo foi salvo antes da coleta dela,
// caso de faltas pessoais/lances livres); no Pt+Reb é pontos +
// rebotes somados jogo a jogo, índice a índice — as duas vêm dos
// mesmos jogos alinhados, então o índice i da soma é o mesmo jogo
// nas duas. Comprimentos diferentes = alinhamento não confiável:
// devolve undefined e nenhum card/perna é montado a partir de
// soma desencontrada.
export function nbaBestSequence(
  stats: NbaPlayer["stats"],
  marketKey: NbaBestMarketKey,
): number[] | undefined {
  if (marketKey !== "pointsRebounds") return stats[marketKey];
  const points = stats.points;
  const rebounds = stats.rebounds;
  if (!points || !rebounds || points.length !== rebounds.length)
    return undefined;
  return points.map((value, i) => value + (rebounds[i] ?? 0));
}

export function nbaUnavailableCount(m: NbaMatch): number {
  const names = new Set<string>();
  for (const team of [m.home, m.away]) {
    for (const p of team.players) {
      if (p.unavailableReason === "lesionado" || p.unavailableReason === "suspenso") {
        names.add(p.name);
      }
    }
  }
  return names.size;
}

// Same "Encerrado" rule as football, with an NBA game's length
// (~2h30) after the saved tip-off.
export function nbaFinished(m: NbaMatch, now: { date: string; minutes: number }): boolean {
  if (m.date < now.date) return true;
  if (m.date > now.date) return false;
  const tipoff = kickoffMinutesOf(m.kickoff);
  if (tipoff === null) return false;
  return tipoff + 150 <= now.minutes;
}
// Hits x/10 e média da sequência no lado escolhido: acima da linha
// no Mais de, abaixo da linha no Menos de. A média é a mesma nos
// dois lados; só a contagem muda.
export function nbaStatsOf(
  seq: number[],
  line: number,
  side: NbaSide = "over",
): { hits: number; avg: number } {
  return sequenceStats(seq, line, side);
}

// Indisponíveis (lesionado/suspenso) do time neste mercado, na ordem
// salva: pinados no topo da página do jogo, com o provável
// substituto embutido. Completamente zerado no mercado não aparece
// (ordem do usuário, 2026-12-18): se o indisponível está zerado mas
// o substituto tem número, o card fica só com o substituto (a página
// esconde a linha zerada); se os dois estão zerados, o card some
// inteiro deste mercado. O dado salvo não é apagado.
export function nbaUnavailablePlayers(
  players: NbaPlayer[],
  marketKey: NbaMarketKey,
): NbaPlayer[] {
  const seen = new Set<string>();
  return players.filter((p) => {
    if (!isOutSituation(p.unavailableReason)) return false;
    if (
      isAllZeroSequence(p.stats[marketKey]) &&
      !(
        p.substitute != null &&
        !isAllZeroSequence(p.substitute.stats[marketKey])
      )
    )
      return false;
    // Linha duplicada do mesmo indisponível não duplica o card
    // pinado (revisão de 2026-12-18).
    const key = nameKey(p.name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ------------------------------------------------------------------
// Camada minutos/rotação (algoritmo-nba.md, camada 2; ativada no
// cálculo interno em 2026-12-17, ordem do usuário via Sophie).
// Entrada: os minutos dos mesmos jogos da sequência de estatísticas,
// alinhados índice a índice, mais recente primeiro — coletados da
// mesma linha do game log da ESPN ou preenchidos pelo backfill só
// com alinhamento exato das 7 estatísticas. Sem minutos salvos, a
// leitura é null: sequência sem minutos não sustenta leitura de
// rotação, e nada é estimado.
//
// As faixas abaixo são descritivas (papel na rotação por média de
// minutos, tendência e estabilidade), não limiares calibrados nem
// selo: nenhum número aqui reordena a pauta, destaca jogador ou
// aparece na tela. Calibração com resultado/CLV etiquetado
// nba/<mercado> e qualquer exibição dependem de aprovação do
// usuário (algoritmo-nba.md, "Valor e calibração").
export type NbaRotationRole =
  | "titular"
  | "sexto-homem"
  | "rotacao"
  | "rotacao-limitada"
  | "fim-de-banco";

export interface NbaMinutesReading {
  // Jogos da sequência com minutos (o comprimento da sequência).
  games: number;
  avgMinutes: number;
  // Minutos do jogo mais recente (índice 0).
  lastGameMinutes: number;
  // Média dos 3 jogos mais recentes (ou de todos, se menos de 3).
  recentAvgMinutes: number;
  // Média dos jogos anteriores aos 3 recentes; null sem amostra
  // anterior suficiente (sequência com menos de 5 jogos).
  previousAvgMinutes: number | null;
  // recentAvg - previousAvg; null junto com previousAvgMinutes.
  trendDelta: number | null;
  // Sequência boa com minutos caindo não é a mesma leitura que com
  // minutos estáveis/subindo (algoritmo-nba.md, camada 2).
  trend: "subindo" | "estavel" | "caindo" | null;
  // Desvio-padrão dos minutos e leitura de estabilidade pelo
  // coeficiente de variação (desvio/média).
  stdevMinutes: number;
  stability: "estavel" | "variavel" | "muito-variavel";
  // Papel na rotação pela média de minutos: 28+ titular, 22+
  // sexto homem, 15+ rotação, 8+ rotação limitada, abaixo disso
  // fim de banco.
  role: NbaRotationRole;
  // Índices (0 = mais recente) de jogos com minutos muito acima do
  // padrão dele — possível garbage time/blowout inflando a linha.
  // Sinalizado na leitura interna, nunca apagado da sequência.
  atypicalHighGames: number[];
  // Índices de jogos com minutos muito abaixo do padrão dele —
  // possível restrição, foul trouble ou saída por lesão no jogo.
  atypicalLowGames: number[];
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

export function nbaMinutesReading(
  minutes: number[] | undefined,
): NbaMinutesReading | null {
  if (!minutes || minutes.length === 0) return null;
  if (!minutes.every((m) => Number.isFinite(m) && m >= 0)) return null;
  const games = minutes.length;
  const avg = averageOf(minutes);
  const recent = minutes.slice(0, 3);
  const recentAvg = averageOf(recent);
  const previous = minutes.slice(3);
  const previousAvg =
    previous.length >= 2 ? averageOf(previous) : null;
  const trendDelta = previousAvg === null ? null : recentAvg - previousAvg;
  const trend =
    trendDelta === null
      ? null
      : trendDelta >= 3
        ? "subindo"
        : trendDelta <= -3
          ? "caindo"
          : "estavel";
  const variance =
    minutes.reduce((acc, m) => acc + (m - avg) ** 2, 0) / games;
  const stdev = Math.sqrt(variance);
  const variation = avg > 0 ? stdev / avg : Number.POSITIVE_INFINITY;
  const stability =
    variation <= 0.15
      ? "estavel"
      : variation <= 0.3
        ? "variavel"
        : "muito-variavel";
  const role: NbaRotationRole =
    avg >= 28
      ? "titular"
      : avg >= 22
        ? "sexto-homem"
        : avg >= 15
          ? "rotacao"
          : avg >= 8
            ? "rotacao-limitada"
            : "fim-de-banco";
  // Atípico: desvio de pelo menos 10 minutos E 40% da mediana dele
  // — os dois juntos, para nem o titular de 38 min flagrar um jogo
  // de 30, nem o fim de banco flagrar qualquer oscilação pequena.
  const med = median(minutes);
  const atypicalHighGames: number[] = [];
  const atypicalLowGames: number[] = [];
  minutes.forEach((m, i) => {
    if (m - med >= 10 && m >= med * 1.4) atypicalHighGames.push(i);
    if (med - m >= 10 && m <= med * 0.6) atypicalLowGames.push(i);
  });
  return {
    games,
    avgMinutes: avg,
    lastGameMinutes: minutes[0] as number,
    recentAvgMinutes: recentAvg,
    previousAvgMinutes: previousAvg,
    trendDelta,
    trend,
    stdevMinutes: stdev,
    stability,
    role,
    atypicalHighGames,
    atypicalLowGames,
  };
}

// ------------------------------------------------------------------
// Mesmo sistema da aba Melhores (2026-12-18), compartilhado entre
// a aba (best.ts) e a lista do jogo (nbaRankedPlayers abaixo):
// piso interno de participação — média de minutos dos mesmos
// jogos da sequência (rotação de verdade, não fim de banco) e
// média mínima no mercado — para leitura trivial de quem quase
// não participa não dominar o topo. Sem minutos salvos não dá
// para conferir participação, então o jogador não é elegível —
// nada é estimado. Nada disso aparece na tela.
export const NBA_BEST_MIN_AVG_MINUTES = 24;
export const NBA_BEST_MARKET_AVG_FLOOR: Record<NbaBestMarketKey, number> = {
  points: 10,
  assists: 3,
  rebounds: 4,
  threeAttempts: 3,
  twoAttempts: 5,
  threeMade: 1.5,
  twoMade: 3,
  // Mercados só das Melhores (2026-12-19), mesmo critério dos
  // demais: piso de média na escala do mercado (falta pessoal de
  // titular gira em 2-3,5; lance livre convertido, 2-6) para
  // leitura trivial de contagem baixa não virar card.
  personalFouls: 2,
  freeThrowsMade: 2,
  // Pt+Reb (2026-12-20): piso na escala da soma — os pisos dos
  // dois mercados que o compõem somados (pontos 10 + rebotes 4),
  // a mesma participação mínima exigida de cada um sozinho.
  pointsRebounds: 14,
};
// Margem normalizada máxima e deslocamento relativo máximo: linha
// longe demais da média em relação ao desvio da sequência (ou em
// relação à própria média) é linha fácil que a casa precifica
// barato — nas Melhores ela não vira card; na lista do jogo ela
// não entra no grupo dos fortes.
export const NBA_BEST_MAX_NORMALIZED_MARGIN = 0.85;
export const NBA_BEST_MAX_RELATIVE_DISPLACEMENT = 0.3;
export const NBA_BEST_MIN_HIT_RATIO = 0.8;
export const NBA_BEST_MIN_GAMES = 7;

// A meia linha personalizada das Melhores, centro meio ponto
// abaixo da média: a distribuição dessas contagens é torta para
// cima (média acima da mediana), então deslocamento simétrico
// enche o topo de Menos de; o Mais de fica pelo menos 1 abaixo
// da média e o Menos de é a meia linha logo acima dela, sempre
// na grade ,5 das linhas da NBA.
export function nbaPersonalLine(average: number, side: NbaSide): number {
  if (side === "over") {
    return Math.max(0.5, Math.floor(average - 1.5) + 0.5);
  }
  return Math.floor(average + 0.5) + 0.5;
}

// Desvio da sequência e margem normalizada de uma linha: quanto a
// linha está deslocada da média em relação ao desvio — linha
// perto da média com muitos hits vale mais que linha longe.
export function nbaSequenceStdev(sequence: number[], average: number): number {
  if (sequence.length === 0) return 0;
  const variance =
    sequence.reduce((sum, v) => sum + (v - average) ** 2, 0) /
    sequence.length;
  return Math.sqrt(variance);
}

export function nbaNormalizedMargin(
  line: number,
  average: number,
  stdev: number,
): number {
  return Math.abs(line - average) / Math.max(stdev, 0.5);
}

// Elegibilidade interna do Menos de na lista do jogo (correção de
// 2026-12-18): a mesma ideia das Melhores — participação de
// verdade para under trivial de quem quase não joga não liderar a
// pauta — com piso um pouco mais baixo que o das Melhores, como
// foi corrigido e medido na época. Elegibilidade só ordena;
// quem some da pauta é só o completamente zerado no mercado.
const NBA_UNDER_MIN_AVG_MINUTES = 20;
const NBA_UNDER_MARKET_AVG_FLOOR: Record<NbaMarketKey, number> = {
  points: 10,
  assists: 2.5,
  rebounds: 3.5,
  threeAttempts: 2.5,
  twoAttempts: 4,
  threeMade: 1,
  twoMade: 2.5,
};

export interface NbaRankedPlayer {
  p: NbaPlayer;
  hits: number;
  avg: number;
  minutesReading: NbaMinutesReading | null;
  // Provável substituto de um lesionado/suspenso, julgado só
  // pelos próprios números (2026-12-18): quando ele está entre
  // os 5 primeiros, a página mostra ele aqui, uma vez só, e tira
  // a sub-linha do card do indisponível; fora dos 5, ele volta
  // para a sub-linha (substituteOnly) e não duplica na pauta.
  substituteOf: string | null;
  substituteOnly: boolean;
}

// A pauta da NBA: quem não está fora (lesionado/suspenso ficam
// pinados no topo, fora daqui), mais o provável substituto do
// indisponível como candidato próprio, deduplicado com a linha
// própria dele quando ela existe. Dúvida/banco ficam na pauta,
// marcados. Completamente zerado neste mercado não entra na
// pauta em nenhum dos lados (ordem do usuário, 2026-12-18) — sem
// o botão de bilhete dele neste mercado; nos outros mercados ele
// aparece normalmente e o dado salvo fica. Mais de 3 zeros neste
// mercado também não entra (2026-12-18, mesmo corte das
// Melhores), salvo banco marcado, que continua visível marcado;
// dúvida com mais de 3 zeros sai. Cada linha carrega
// também a leitura interna de minutos/rotação (null sem minutos
// salvos); ela não aparece na tela.
//
// Ordem (2026-12-18, mesmo sistema das Melhores na linha/lado
// escolhidos): primeiro os fortes — quem cumpre o perfil das
// Melhores nesta linha (disponível, participação acima do piso,
// pelo menos 80% dos jogos do lado certo, linha perto da média
// na margem normalizada e no deslocamento relativo) — na ordem
// das Melhores: frequência, hits, margem normalizada menor,
// escala da média maior. Depois o resto, na mesma leitura com
// demérito limitado: inelegível no lado perde o equivalente a 2
// hits e dúvida/banco perde mais 1 (a correção do Menos de,
// agora valendo pros dois lados — situação e minutos primeiro,
// sem esconder ninguém); desempate por elegível, depois a
// margem — no Menos de, a distância com sinal da correção
// (média logo abaixo da linha é o desempate bom, média acima
// nunca passa na frente de média abaixo com os mesmos hits); no
// Mais de, a margem normalizada das Melhores — e por fim a
// escala da média e o nome. Células, x/10 e bilhete leem a mesma
// sequência/linha/lado de antes; só a ordem muda.
export function nbaRankedPlayers(
  players: NbaPlayer[],
  marketKey: NbaMarketKey,
  line: number,
  side: NbaSide = "over",
): NbaRankedPlayer[] {
  // Assistências/Rebotes não têm Menos de na página do jogo
  // (2026-12-18; nas Melhores voltou em 2026-12-19): mesmo se
  // quem chama pedir "under" neles, a pauta é a do Mais de.
  if (!nbaSideAvailable(marketKey, side)) side = "over";
  // Situação em qualquer linha do time: substituto que ele mesmo
  // está fora não entra como candidato.
  const situationOut = new Set<string>();
  for (const p of players) {
    if (isOutSituation(p.unavailableReason)) situationOut.add(nameKey(p.name));
  }
  // Situação mesclada das linhas próprias (revisão de 2026-12-18):
  // a pauta deduplicava pela primeira linha, então linha limpa
  // duplicada ressuscitava quem outra linha marcava
  // lesionado/suspenso (voltava à pauta) ou banco/dúvida (voltava
  // sem marca, elegível a forte e a "+ Bilhete"). Agora vale o
  // conjunto: fora em qualquer linha sai da pauta; banco/dúvida
  // em qualquer linha marca a linha exibida.
  const reasonsByName = new Map<string, Set<string>>();
  for (const p of players) {
    if (!p.unavailableReason) continue;
    const key = nameKey(p.name);
    const reasons = reasonsByName.get(key) ?? new Set<string>();
    reasons.add(p.unavailableReason);
    reasonsByName.set(key, reasons);
  }
  // Quem substitui quem, para identificar a linha própria do
  // substituto sem duplicar a sub-linha do indisponível.
  const substituteOfByName = new Map<string, string>();
  for (const p of players) {
    if (!isOutSituation(p.unavailableReason) || !p.substitute) continue;
    const key = nameKey(p.substitute.name);
    if (!substituteOfByName.has(key)) substituteOfByName.set(key, p.name);
  }
  const rows: NbaRankedPlayer[] = [];
  const seen = new Set<string>();
  for (const p of players) {
    if (isOutSituation(p.unavailableReason)) continue;
    const key = nameKey(p.name);
    const reasons = reasonsByName.get(key);
    // Fora em qualquer linha dele: fora da pauta, mesmo com outra
    // linha limpa duplicada (revisão de 2026-12-18).
    if (reasons?.has("lesionado") || reasons?.has("suspenso")) continue;
    if (isAllZeroSequence(p.stats[marketKey])) continue;
    // Máximo de 3 zeros na pauta (2026-12-18); banco marcado é a
    // exceção e continua visível marcado — dúvida junto cancela a
    // exceção, como no futebol.
    const benchException =
      reasons?.has("banco") === true && reasons?.has("duvida") !== true;
    if (exceedsMaxZeros(p.stats[marketKey]) && !benchException) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    const markedReason = reasons?.has("banco")
      ? ("banco" as const)
      : reasons?.has("duvida")
        ? ("duvida" as const)
        : null;
    rows.push({
      p: { ...p, unavailableReason: markedReason },
      ...nbaStatsOf(p.stats[marketKey], line, side),
      minutesReading: nbaMinutesReading(p.minutes),
      substituteOf: substituteOfByName.get(key) ?? null,
      substituteOnly: false,
    });
  }
  // Substituto do indisponível sem linha própria neste mercado:
  // candidato próprio, pelos números e minutos dele. Se a linha
  // própria existe (mesmo zerada neste mercado), ela é a dele e
  // ele não duplica.
  for (const p of players) {
    if (!isOutSituation(p.unavailableReason) || !p.substitute) continue;
    const sub = p.substitute;
    const key = nameKey(sub.name);
    if (seen.has(key) || situationOut.has(key)) continue;
    if (players.some((own) => nameKey(own.name) === key)) continue;
    if (isAllZeroSequence(sub.stats[marketKey])) continue;
    // Substituto também passa pelo corte de 3 zeros (2026-12-18):
    // ele não é indisponível nem banco marcado, entra pelos
    // próprios números — e a sub-linha do card do indisponível
    // segue a mesma regra na página, para ele não voltar por lá.
    if (exceedsMaxZeros(sub.stats[marketKey])) continue;
    seen.add(key);
    const own: NbaPlayer = {
      name: sub.name,
      position: sub.position ?? null,
      stats: sub.stats,
      minutes: sub.minutes,
      unavailableReason: null,
      substitute: null,
    };
    rows.push({
      p: own,
      ...nbaStatsOf(sub.stats[marketKey], line, side),
      minutesReading: nbaMinutesReading(sub.minutes),
      substituteOf: p.name,
      substituteOnly: true,
    });
  }
  const judged = rows.map((row) => {
    const seq = row.p.stats[marketKey];
    const games = seq.length;
    const ratio = games > 0 ? row.hits / games : 0;
    const stdev = nbaSequenceStdev(seq, row.avg);
    const displacement = Math.abs(line - row.avg);
    const margin = nbaNormalizedMargin(line, row.avg, stdev);
    const avgScale = row.avg / NBA_BEST_MARKET_AVG_FLOOR[marketKey];
    const marked =
      row.p.unavailableReason === "duvida" ||
      row.p.unavailableReason === "banco";
    const bestEligible =
      !marked &&
      row.minutesReading !== null &&
      row.minutesReading.avgMinutes >= NBA_BEST_MIN_AVG_MINUTES &&
      row.avg >= NBA_BEST_MARKET_AVG_FLOOR[marketKey] &&
      games >= NBA_BEST_MIN_GAMES;
    const strong =
      bestEligible &&
      ratio >= NBA_BEST_MIN_HIT_RATIO &&
      row.avg > 0 &&
      displacement / row.avg <= NBA_BEST_MAX_RELATIVE_DISPLACEMENT &&
      margin <= NBA_BEST_MAX_NORMALIZED_MARGIN;
    const eligible =
      side === "under"
        ? !marked &&
          row.minutesReading !== null &&
          row.minutesReading.avgMinutes >= NBA_UNDER_MIN_AVG_MINUTES &&
          row.avg >= NBA_UNDER_MARKET_AVG_FLOOR[marketKey]
        : bestEligible;
    const score = row.hits - (eligible ? 0 : 2) - (marked ? 1 : 0);
    // Distância da média até a linha em relação ao desvio, com
    // sinal (correção do Menos de): média logo abaixo da linha é
    // o desempate bom; média acima da linha fica atrás de
    // qualquer média abaixo.
    const closeness =
      row.avg <= line
        ? (line - row.avg) / Math.max(stdev, 0.5)
        : 10 + (row.avg - line) / Math.max(stdev, 0.5);
    return { row, games, ratio, margin, avgScale, strong, eligible, score, closeness };
  });
  return judged
    .sort(
      (a, b) =>
        Number(b.strong) - Number(a.strong) ||
        (a.strong && b.strong
          ? b.ratio - a.ratio ||
            b.row.hits - a.row.hits ||
            a.margin - b.margin ||
            b.avgScale - a.avgScale
          : b.score - a.score ||
            Number(b.eligible) - Number(a.eligible) ||
            (side === "under"
              ? a.closeness - b.closeness ||
                Math.abs(line - a.row.avg) - Math.abs(line - b.row.avg)
              : a.margin - b.margin || b.avgScale - a.avgScale)) ||
        a.row.p.name.localeCompare(b.row.p.name),
    )
    .map(({ row }) => row);
}

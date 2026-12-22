// Camada 1 — núcleo comum dos algoritmos (separação futebol/NBA,
// ordem do usuário via Sophie, 2026-12-17). Só o que é neutro entre
// os esportes mora aqui: a situação do jogador, sequência/média/hits
// x/10 numa linha e a formatação de número da tela. Nenhuma regra de um
// esporte mora aqui: o futebol vive em ./football.ts (selo Regular,
// destaque, função × mercado, zeros, domínio, profundidade,
// confronto direto) e a NBA em ./nba.ts (mercados, linhas e
// ordenação por hits/média, sem selo nem destaque). Um esporte novo
// entra com o módulo dele, sem tocar nos outros.

export type SportId = "futebol" | "nba";

// Situação do jogador, vocabulário comum aos dois esportes:
// lesionado/suspenso fora; dúvida e banco ficam na lista marcados.
export type PlayerSituation =
  | "lesionado"
  | "suspenso"
  | "duvida"
  | "banco"
  | null
  | undefined;

export function isOutSituation(situation: PlayerSituation): boolean {
  return situation === "lesionado" || situation === "suspenso";
}

// Jogador completamente zerado no mercado (ordem do usuário,
// 2026-12-18: "Os jogadores que estão completamente zerados nem faz
// sentido aparecerem"): sequência não vazia com todos os jogos em
// zero. Ele some das listas daquele mercado — pauta, indisponível,
// substituto, Melhores e seleção pro bilhete — nos dois esportes e
// nos dois lados da linha (no Menos de, zerado é 10/10 trivial).
// É só exibição: o dado salvo fica, e nos mercados em que ele tem
// número ele continua aparecendo normalmente.
export function isAllZeroSequence(sequence: number[]): boolean {
  return sequence.length > 0 && sequence.every((v) => v === 0);
}

// Máximo de zeros na sequência para aparecer (ordem do usuário,
// 2026-12-18: primeiro "filtro de até no máximo 3 zeros na média,
// o resto tira, isso na aba melhores"; depois, vendo jogador com
// 4 zeros na lista do jogo, o corte passou a valer também nas
// listas dos jogos, nos dois esportes). A exceção é só situação
// marcada que precisa continuar visível: indisponível pinado no
// topo e quem está no banco, marcado "Banco" — esses ficam mesmo
// com mais de 3 zeros. Dúvida não é exceção: com mais de 3 zeros
// sai da lista, como já saía no futebol pela regra dos zeros.
// Só exibição: o dado salvo fica. A única exceção por linha é do
// futebol e mora lá (football.ts: linha 0,5 aceita até 4 zeros
// com perfil de valor em função inesperada, ordem de
// 2026-12-18); este teto compartilhado e a NBA não mudam.
export const MAX_ZEROS_IN_SEQUENCE = 3;

export function zerosInSequence(sequence: number[]): number {
  return sequence.filter((v) => v === 0).length;
}

export function exceedsMaxZeros(sequence: number[]): boolean {
  return zerosInSequence(sequence) > MAX_ZEROS_IN_SEQUENCE;
}

// Frequência mínima do card das Melhores (ordem do usuário,
// 2026-12-18: vendo jogador selecionado como melhor em outros
// dias com 4-5 jogos abaixo da linha, "é pra aparecer somente
// jogadores que tem média 7/10 8/10 9/10 10/10"): só entra card
// que bateu a linha/lado do card em pelo menos 70% dos jogos da
// sequência (7/10 ou equivalente em sequência mais curta, ex.
// 5/7, 6/8). Vale nos dois esportes; a NBA já exigia 80% no
// perfil dela (NBA_BEST_MIN_HIT_RATIO), que continua valendo por
// cima deste piso. No futebol o piso entra na definição de forte
// (isFootballBestStrong), então a ordem das listas do jogo — o
// mesmo sistema — acompanha: destaque/perfil de valor abaixo de
// 70% continua na lista com selo/destaque, só não é forte nem
// vira card. Exceção só da linha 0,5 do futebol (2026-12-18, a
// odd da 0,5 só vem boa com zeros): piso de 60% nela, definido
// em football.ts (meetsFootballBestFrequency); este piso
// compartilhado e a NBA não mudam.
export const BEST_MIN_HIT_RATIO = 0.7;

export function meetsBestFrequency(hits: number, games: number): boolean {
  return games > 0 && hits / games >= BEST_MIN_HIT_RATIO;
}

// Faixa de frequência do card das Melhores (ordem do usuário,
// 2026-12-18: "deixar jogadores que são 7/10 por último"): a aba
// ordena primeiro pela faixa — 10/10, 9/10, 8/10 e por último
// 7/10 — e só dentro da faixa vale o critério de ordenação de
// cada esporte. Sequência mais curta entra na faixa proporcional:
// 5/7 (71%) e 7/9 (78%) são faixa 7, 6/7 (86%) é faixa 8. É só
// ordem de exibição: nenhum filtro muda.
export function bestFrequencyBand(hits: number, games: number): number {
  if (games <= 0) return 0;
  return Math.min(10, Math.floor((hits / games) * 10 + 1e-9));
}

// Lado da linha: Mais de (acima) ou Menos de (abaixo). O futebol
// só usa Mais de; a NBA e o bilhete usam os dois.
export type LineSide = "over" | "under";

// Média simples de uma lista de números; lista vazia lê 0 (o
// mesmo tratamento que cada reduce inline dava à sequência
// curta/vazia). Era recalculada em sequenceStats, nbaStatsOf,
// na montagem da perna NBA do bilhete e em vários reduces
// inline dos algoritmos (deduplicação clean code, 2026-12-21).
// Soma inteira de propósito (provas de lateral/ala em Chutes,
// que comparam soma × fator sem float) e variância/desvio
// continuam reduces próprios: fórmula diferente, não média.
export function averageOf(values: number[]): number {
  return values.length > 0
    ? values.reduce((a, b) => a + b, 0) / values.length
    : 0;
}

// Quantos jogos da sequência bateram a linha no lado escolhido:
// acima no Mais de, abaixo no Menos de (valor igual à linha não
// conta em nenhum lado, como sempre).
export function hitsOnLine(
  sequence: number[],
  line: number,
  side: LineSide = "over",
): number {
  return sequence.filter((v) => (side === "under" ? v < line : v > line))
    .length;
}

// Sequência dos últimos jogos (mais recente primeiro): quantos
// bateram a linha (hits x/10) e a média da sequência. A média é
// a mesma nos dois lados; só a contagem muda.
export function sequenceStats(
  sequence: number[],
  line: number,
  side: LineSide = "over",
): { hits: number; avg: number } {
  return { hits: hitsOnLine(sequence, line, side), avg: averageOf(sequence) };
}

export function fmt1(n: number): string {
  return n.toFixed(1).replace(".", ",");
}

// A média do protótipo Jogo Final 2 sai com duas casas ("3,60").
export function fmt2(n: number): string {
  return n.toFixed(2).replace(".", ",");
}

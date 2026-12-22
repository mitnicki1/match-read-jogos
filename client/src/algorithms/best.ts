// Aba Melhores (pedido do usuário, 2026-12-18, a partir de um print
// de props: "Uma aba só com as melhores médias, independente do
// mercado"). Só leitura dos jogos já salvos, sem coleta nova, sem
// odd/foto/PRA/últimos 15 inventados: cada card é um jogador num
// mercado, com lado (Mais de/Menos de), linha, frase de quantas
// vezes bateu/ficou abaixo nos últimos jogos, média, x/10 e as
// barrinhas jogo a jogo (recente primeiro). Sem teto por jogo nem
// por jogador — a lista é rolável e ordenada; quem monta o bilhete
// continua sendo o usuário, no botão "+ Bilhete" de cada card.
//
// Completamente zerado no mercado não entra em nenhum dos esportes
// (ordem do usuário, 2026-12-18) — no futebol a regra dos zeros e
// na NBA o piso de média já barravam, a checagem explícita mantém a
// ordem valendo se aqueles pisos mudarem. Só exibição: o dado salvo
// fica.
//
// Filtro de zeros (ordem do usuário, 2026-12-18: "filtro de até
// no máximo 3 zeros na média, o resto tira, isso na aba
// melhores"; no mesmo dia, vendo 4 zeros na lista do jogo, o
// corte passou a valer nas listas também): sequência com mais de
// 3 jogos em zero no mercado não vira card, nos dois esportes e
// nos dois lados. O limite é o compartilhado do núcleo comum
// (MAX_ZEROS_IN_SEQUENCE), o mesmo das listas dos jogos.
// Exceção só do futebol, só na linha 0,5 (ordem do usuário,
// 2026-12-18: a odd da 0,5 só vem boa com zeros, "até uns 4
// zeros na média"): card 0,5 de função inesperada com perfil de
// valor aceita até 4 zeros; demais linhas do futebol e a NBA
// inteira seguem no máximo de 3 (footballMaxZerosForLine).
//
// Frequência mínima de 70% na linha/lado do card (ordem do
// usuário, 2026-12-18, vendo em outros dias card com 4-5 jogos
// abaixo da linha: "é pra aparecer somente jogadores que tem
// média 7/10 8/10 9/10 10/10"): piso compartilhado do núcleo
// comum (BEST_MIN_HIT_RATIO/meetsBestFrequency), todos os dias,
// nos dois esportes. No futebol era o vazamento — o selo
// Regular já exigia 70%, mas destaque/perfil de valor entrava
// com 6/10, 5/10 e até 4/10 na 1,5; agora a definição de forte
// (isFootballBestStrong) e a montagem do card exigem o piso. Na
// NBA o perfil já exigia 80%, que continua valendo por cima.
// A mesma exceção da 0,5 ajusta o piso só nela: 60% (6 de 10
// com 4 zeros) no futebol, rebaixada atrás das 1,5 — na ordem
// da aba ela cai na faixa de frequência 6, depois de todas as
// faixas 7/10 pra cima (meetsFootballBestFrequency).
//
// Situação é mais rígida que a página do jogo, nos dois esportes:
// lesionado, suspenso, banco e dúvida em QUALQUER mercado do jogo
// tiram o jogador da aba (na página do jogo banco/dúvida seguem
// listados, marcados). Substituto só entra pelos próprios números,
// deduplicado: no futebol, o do indisponível e o de quem foi pro
// banco já vêm julgados como candidatos próprios na lista
// aprovada; na NBA, o substituto embutido do indisponível entra
// como candidato próprio, com os minutos dele — o mesmo que a
// lista do jogo faz desde 2026-12-18.
//
// Futebol: candidatos de todos os mercados visíveis da liga, pela
// mesma lista aprovada da página do jogo (approvedInMarket com o
// contexto de cada jogo — domínio, confronto direto, faltas dos
// times, árbitro, formação/confirmação): os fortes da lista
// inteira de aprovados (bestCandidates — destaque, selo Regular
// ou perfil de valor sem contexto contra barrando o selo,
// disponível), inclusive quem ficou fora dos 5 da página do jogo
// e o substituto de quem foi pro banco, julgado pelos próprios
// números como candidato próprio. Só Mais de. Linha é a do
// selo/perfil (ticketLineFor) com a prioridade de 2026-12-18
// ("prioriza 1,5 e rebaixa 0,5" — na maioria das linhas 0,5 a
// odd é baixa e nem compensa): 1,5 principal; 0,5 só entra
// quando é função inesperada com prova na sequência
// (isFootballBestStrong), rebaixada abaixo das 1,5; 2,5 só
// excepcional, abaixo das duas. Ordem (2026-12-18, "deixar
// jogadores que são 7/10 por último"): primeiro a faixa de
// frequência na linha do card (bestFrequencyBand — 10/10, 9/10,
// 8/10 e por último 7/10, equivalentes proporcionais na faixa
// deles); dentro da faixa, a mesma da página do jogo
// (compareFootballBest — faixa de linha, destaque, selo, score
// de valor, frequência na linha), com o horário antes do nome
// entre jogos. A página do jogo não muda: lá os 5 seguem só o
// compareFootballBest.
// Desde 2026-12-18 a página do jogo mostra os 5 primeiros do
// compareFootballBest por time/mercado, então card e lista do
// jogo não divergem de critério de força: quem é forte aqui está
// no topo lá (ou logo abaixo dos 5, se houver mais de 5 fortes),
// salvo a situação mais rígida da aba, abaixo, e a faixa de
// frequência, que só ordena a aba.
//
// NBA: todos os mercados das Melhores têm Mais de e Menos de
// (os dois lados, iterados abaixo). O Menos de de
// Assistências e Rebotes, tirado em 2026-12-18, VOLTOU só aqui
// em 2026-12-19 (correção de escopo do usuário: "é mercado NBA na
// aba Melhores. Não precisa mexer listas página jogo") — na
// página do jogo esses dois seguem só Mais de. Na mesma ordem
// entraram faltas pessoais e lances livres convertidos, mercados
// só das Melhores (NBA_BEST_MARKETS), com sequência coletada da
// ESPN nos mesmos jogos; jogo salvo ainda sem essa sequência não
// monta card neles até o backfill/refresh preencher. Pt+Reb
// (pontos + rebotes) entrou em 2026-12-20, também só aqui: a
// sequência é a soma jogo a jogo das sequências salvas de pontos
// e rebotes, alinhadas índice a índice (nbaBestSequence, em
// ./nba.ts) — sem coleta nova e sem botão na página do jogo;
// comprimentos desencontrados não montam card. Média, linha
// personalizada e os dois lados seguem o critério de sempre.
// Linha personalizada por jogador/mercado/lado — a meia linha
// deslocada da média dele, com o centro meio ponto abaixo da média:
// a distribuição dessas contagens é torta para cima (média acima da
// mediana), então deslocamento simétrico enche o topo de Menos de;
// o Mais de fica pelo menos 1 abaixo da média e o Menos de é a
// meia linha logo acima dela. Piso interno de
// participação: média de minutos dos mesmos jogos (sem exibir
// minutos) e média mínima no mercado, para under trivial de quem
// quase não participa não dominar o topo. Só entra quem bateu/
// ficou abaixo em pelo menos 80% dos jogos da sequência. Ordem:
// primeiro a faixa de frequência (bestFrequencyBand — 10/10,
// 9/10, 8/10; a faixa 7 não existe aqui pelo piso de 80%), e
// dentro da faixa hits x/10, margem normalizada (deslocamento da
// linha em relação ao desvio da sequência — linha perto da média
// com muitos hits vale mais que linha longe), média. Desde
// 2026-12-18 a lista do
// jogo usa este mesmo sistema na linha/lado escolhidos pelo
// usuário para definir os 5 primeiros de cada time/mercado
// (nbaRankedPlayers, constantes compartilhadas em ./nba.ts); a
// aba continua na linha personalizada, então card e topo da
// lista coincidem quando a linha escolhida é a personalizada.

import {
  averageOf,
  bestFrequencyBand,
  exceedsMaxZeros,
  hitsOnLine,
  isAllZeroSequence,
  meetsBestFrequency,
  zerosInSequence,
} from "./core";
import {
  approvedInMarket,
  compareFootballBest,
  footballApprovalArgs,
  footballMatchContext,
  footballMaxZerosForLine,
  isFootballBestStrong,
  meetsFootballBestFrequency,
  statLines,
  ticketLineFor,
  visibleStats,
  type ApprovedPlayer,
  type Match,
  type Regular,
  type StatKey,
} from "./football";
import {
  NBA_BEST_MARKET_AVG_FLOOR,
  NBA_BEST_MAX_NORMALIZED_MARGIN,
  NBA_BEST_MAX_RELATIVE_DISPLACEMENT,
  NBA_BEST_MIN_AVG_MINUTES,
  NBA_BEST_MIN_GAMES,
  NBA_BEST_MARKETS,
  NBA_BEST_MIN_HIT_RATIO,
  nbaBestSequence,
  nbaMinutesReading,
  nbaNormalizedMargin,
  nbaPersonalLine,
  nbaSequenceStdev,
  type NbaBestMarketKey,
  type NbaMatch,
  type NbaPlayer,
  type NbaSide,
} from "./nba";
import { kickoffMinutesOf, nameKey } from "../../../server/src/shared";

export interface BestCard {
  // Identidade do card (jogo + time + jogador + mercado + lado):
  // deduplica o mesmo jogador vindo de duas linhas salvas.
  id: string;
  playerName: string;
  position: string | null;
  team: "home" | "away";
  teamName: string;
  homeTeam: string;
  awayTeam: string;
  date: string;
  kickoff: string;
  league: string;
  stat: StatKey | NbaBestMarketKey;
  statLabel: string;
  side: NbaSide;
  line: number;
  hits: number;
  games: number;
  average: number;
  sequence: number[];
  highlighted: boolean;
  regular: Regular | null;
  substituteOf: string | null;
}

export interface FootballBestCard extends BestCard {
  sport: "futebol";
  stat: StatKey;
  side: "over";
  match: Match;
  player: ApprovedPlayer;
}

export interface NbaBestCard extends BestCard {
  sport: "nba";
  stat: NbaBestMarketKey;
  match: NbaMatch;
}

export type AnyBestCard = FootballBestCard | NbaBestCard;

// Jogo já começou (data/horário salvos em America/Sao_Paulo): dia
// passado, ou hoje com o horário de início já passado. Jogo das
// 00h/00hxx de um dia futuro ainda não começou (aparece nas
// Melhores desse dia, o dia salvo dele — nunca no anterior); no
// próprio dia, a partir das 00h ele já começou e sai da aba.
// Horário ilegível não esconde o jogo no escuro, como a marca
// "Encerrado".
export function matchStarted(
  date: string,
  kickoff: string,
  now: { date: string; minutes: number },
): boolean {
  if (date < now.date) return true;
  if (date > now.date) return false;
  const kickoffMinutes = kickoffMinutesOf(kickoff);
  if (kickoffMinutes === null) return false;
  return kickoffMinutes <= now.minutes;
}


// ------------------------------------------------------------------
// Futebol
// ------------------------------------------------------------------

function footballSituationOut(match: Match): Map<string, Set<string>> {
  // nameKey -> times em que ele está fora (lesionado/suspenso/banco/
  // dúvida em algum mercado visível, na linha dele ou como
  // substituto embutido marcado).
  const out = new Map<string, Set<string>>();
  const mark = (team: "home" | "away", name: string) => {
    const key = nameKey(name);
    const teams = out.get(key) ?? new Set<string>();
    teams.add(team);
    out.set(key, teams);
  };
  for (const team of ["home", "away"] as const) {
    for (const stat of visibleStats(match.league)) {
      for (const line of statLines(match[team], stat.key)) {
        if (line.unavailableReason) mark(team, line.name);
        // Veículo legado: linha com substituto e sem motivo é o
        // indisponível segurando a vaga do substituto.
        else if (line.substitute) mark(team, line.name);
        if (line.substitute?.unavailableReason)
          mark(team, line.substitute.name);
      }
    }
  }
  return out;
}

export function footballBestCards(
  matches: Match[],
  day: string | null,
  now: { date: string; minutes: number },
): FootballBestCard[] {
  if (day === null) return [];
  const cards = new Map<string, FootballBestCard>();
  for (const match of matches) {
    if (match.date !== day) continue;
    if (matchStarted(match.date, match.kickoff, now)) continue;
    // Mesmo contexto da página do jogo (footballMatchContext /
    // footballApprovalArgs em ./football.ts).
    const matchContext = footballMatchContext(match);
    const situationOut = footballSituationOut(match);
    for (const team of ["home", "away"] as const) {
      const teamName = team === "home" ? match.homeTeam : match.awayTeam;
      for (const stat of visibleStats(match.league)) {
        const approval = approvedInMarket(
          footballApprovalArgs(match, matchContext, team, stat.key),
        );
        // A lista inteira de aprovados na ordem das Melhores, não
        // só os 5 da página do jogo: forte fora dos 5 continua
        // card aqui, e o substituto de quem foi pro banco já vem
        // julgado como candidato próprio, sem duplicar.
        for (const player of approval.bestCandidates) {
          if (isAllZeroSequence(player.sequence)) continue;
          if (situationOut.get(nameKey(player.name))?.has(team)) continue;
          if (!isFootballBestStrong(player)) continue;
          const { line, hits, games } = ticketLineFor({
            regular: player.regular,
            valueLine: player.valueLine,
            unexpectedHalfProof: player.unexpectedHalfProof,
            sequence: player.sequence,
          });
          // Corte de zeros e piso de frequência na linha do card
          // (ordens do usuário, 2026-12-18: máximo 3 zeros e só
          // 7/10 pra cima nas Melhores, todos os dias; exceção só
          // da linha 0,5 do futebol — até 4 zeros e 6/10, porque
          // a odd da 0,5 só vem boa com zeros).
          // isFootballBestStrong já exige os dois; a checagem no
          // card mantém a ordem valendo se aquela definição
          // mudar — era o vazamento: destaque/perfil de valor
          // entrava com 4-6 de 10 na 1,5.
          if (zerosInSequence(player.sequence) > footballMaxZerosForLine(line))
            continue;
          if (!meetsFootballBestFrequency(line, hits, games)) continue;
          const id = `${match.date}|${nameKey(match.homeTeam)}|${nameKey(match.awayTeam)}|${team}|${nameKey(player.name)}|${stat.key}|over`;
          if (cards.has(id)) continue;
          cards.set(id, {
            id,
            sport: "futebol",
            match,
            player,
            playerName: player.name,
            position: player.position,
            team,
            teamName,
            homeTeam: match.homeTeam,
            awayTeam: match.awayTeam,
            date: match.date,
            kickoff: match.kickoff,
            league: match.league,
            stat: stat.key,
            statLabel: stat.label,
            side: "over",
            line,
            hits,
            games,
            average: player.average,
            sequence: player.sequence,
            highlighted: player.highlighted,
            regular: player.regular,
            substituteOf: player.substituteOf,
          });
        }
      }
    }
  }
  // Faixa de frequência primeiro (2026-12-18: 7/10 por último;
  // a exceção da 0,5, 6/10, cai na faixa 6, depois de todas);
  // dentro da faixa, o critério atual intacto.
  return [...cards.values()].sort(
    (a, b) =>
      bestFrequencyBand(b.hits, b.games) -
        bestFrequencyBand(a.hits, a.games) ||
      compareFootballBest(a.player, b.player) ||
      a.kickoff.localeCompare(b.kickoff) ||
      a.playerName.localeCompare(b.playerName),
  );
}

// ------------------------------------------------------------------
// NBA
// ------------------------------------------------------------------

// Piso interno de participação, margem e linha personalizada são
// os compartilhados de ./nba.ts — o mesmo sistema que ordena os
// 5 primeiros da lista do jogo (2026-12-18), sem constante
// duplicada para divergir.

interface NbaCandidate {
  name: string;
  position: string | null;
  stats: NbaPlayer["stats"];
  minutes: number[] | undefined;
  substituteOf: string | null;
}

export function nbaBestCards(
  matches: NbaMatch[],
  day: string | null,
  now: { date: string; minutes: number },
): NbaBestCard[] {
  if (day === null) return [];
  type ScoredCard = NbaBestCard & { margin: number; avgScale: number };
  const cards = new Map<string, ScoredCard>();
  // Resgate de cobertura (2026-12-20, relato do usuário: jogo das
  // 00h não renderizava nas Melhores). O filtro de dia/horário já
  // estava certo — jogo 00h/00hxx entra no dia salvo dele, sem
  // duplicar nem cair no dia anterior, e os demais jogos da
  // madrugada apareciam; o Clippers x Pacers de 21/12 0h era o
  // único jogo da janela salva sem NENHUM card dentro dos tetos
  // de margem/deslocamento, então sumia da aba e do filtro de
  // jogo como se não existisse. Jogo do dia selecionado, ainda
  // não começado, que ficar sem card entra com a leitura mais
  // próxima dos tetos (menor estouro relativo entre margem e
  // deslocamento), uma só, e só relaxando esses dois tetos:
  // situação, minutos, média mínima, zeros e 80% seguem valendo
  // inteiros. Jogo que já tem card não muda em nada.
  const consideredMatchIds = new Set<number>();
  const rescueByMatch = new Map<
    number,
    { card: ScoredCard; penalty: number }
  >();
  for (const match of matches) {
    // Dia selecionado é o dia salvo do jogo (calendário
    // America/Sao_Paulo): 00h/00hxx pertence a esse dia, não ao
    // anterior, e aparece uma vez só.
    if (match.date !== day) continue;
    if (matchStarted(match.date, match.kickoff, now)) continue;
    consideredMatchIds.add(match.id);
    for (const team of ["home", "away"] as const) {
      const teamName = team === "home" ? match.homeTeam : match.awayTeam;
      const players = match[team].players;
      // Situação em qualquer linha do time tira o jogador da aba,
      // inclusive se ele aparecer como substituto de outro
      // (revisão de 2026-12-18: linha própria limpa duplicada não
      // ressuscita quem outra linha dele marca banco/dúvida/fora
      // — o candidato próprio também passa por este conjunto).
      const situationOut = new Set<string>();
      for (const p of players) {
        if (p.unavailableReason) situationOut.add(nameKey(p.name));
      }
      const candidates: NbaCandidate[] = [];
      const seen = new Set<string>();
      for (const p of players) {
        if (p.unavailableReason) continue;
        const key = nameKey(p.name);
        if (seen.has(key) || situationOut.has(key)) continue;
        seen.add(key);
        candidates.push({
          name: p.name,
          position: p.position ?? null,
          stats: p.stats,
          minutes: p.minutes,
          substituteOf: null,
        });
      }
      // Substituto do indisponível (lesionado/suspenso), pelos
      // próprios números e minutos; se ele já tem linha própria no
      // time, aquela vale e ele não duplica.
      for (const p of players) {
        if (
          p.unavailableReason !== "lesionado" &&
          p.unavailableReason !== "suspenso"
        )
          continue;
        const sub = p.substitute;
        if (!sub) continue;
        const key = nameKey(sub.name);
        if (seen.has(key) || situationOut.has(key)) continue;
        seen.add(key);
        candidates.push({
          name: sub.name,
          position: sub.position ?? null,
          stats: sub.stats,
          minutes: sub.minutes,
          substituteOf: p.name,
        });
      }
      for (const candidate of candidates) {
        const minutes = nbaMinutesReading(candidate.minutes);
        if (!minutes || minutes.avgMinutes < NBA_BEST_MIN_AVG_MINUTES) continue;
        for (const market of NBA_BEST_MARKETS) {
          // No Pt+Reb a sequência é derivada (pontos + rebotes
          // jogo a jogo, alinhados); nos demais, a salva.
          const sequence = nbaBestSequence(candidate.stats, market.key);
          // Mercado só das Melhores sem sequência salva neste
          // jogo (coleta anterior a 2026-12-19, backfill ainda
          // não preencheu) ou Pt+Reb com pontos/rebotes de
          // comprimentos desencontrados: sem dado confiável,
          // sem card — nada estimado.
          if (!sequence || sequence.length === 0) continue;
          if (isAllZeroSequence(sequence)) continue;
          if (exceedsMaxZeros(sequence)) continue;
          const games = sequence.length;
          if (games < NBA_BEST_MIN_GAMES) continue;
          const average = averageOf(sequence);
          if (average < NBA_BEST_MARKET_AVG_FLOOR[market.key]) continue;
          const stdev = nbaSequenceStdev(sequence, average);
          // Os dois lados em todos os mercados das Melhores
          // (2026-12-19): Menos de de Assistências/Rebotes voltou
          // só aqui; faltas pessoais e lances livres convertidos
          // entram nos dois lados pelo mesmo critério.
          for (const side of ["over", "under"] as const) {
            const line = nbaPersonalLine(average, side);
            const hits = hitsOnLine(sequence, line, side);
            // Piso geral das Melhores (70%, ordem do usuário
            // 2026-12-18) por baixo do perfil da NBA, que já
            // exigia 80% (NBA_BEST_MIN_HIT_RATIO) — os dois valem.
            if (!meetsBestFrequency(hits, games)) continue;
            if (hits / games < NBA_BEST_MIN_HIT_RATIO) continue;
            const displacement = Math.abs(line - average);
            const margin = nbaNormalizedMargin(line, average, stdev);
            const id = `nba|${match.date}|${nameKey(match.homeTeam)}|${nameKey(match.awayTeam)}|${team}|${nameKey(candidate.name)}|${market.key}|${side}`;
            if (cards.has(id)) continue;
            const card: ScoredCard = {
              id,
              sport: "nba",
              match,
              playerName: candidate.name,
              position: candidate.position,
              team,
              teamName,
              homeTeam: match.homeTeam,
              awayTeam: match.awayTeam,
              date: match.date,
              kickoff: match.kickoff,
              league: "NBA",
              stat: market.key,
              statLabel: market.label,
              side,
              line,
              hits,
              games,
              average,
              sequence,
              highlighted: false,
              regular: null,
              substituteOf: candidate.substituteOf,
              margin,
              avgScale: average / NBA_BEST_MARKET_AVG_FLOOR[market.key],
            };
            const penalty = Math.max(
              margin / NBA_BEST_MAX_NORMALIZED_MARGIN,
              displacement / average / NBA_BEST_MAX_RELATIVE_DISPLACEMENT,
            );
            if (penalty > 1) {
              // Fora dos tetos de margem/deslocamento: não vira
              // card, mas fica como candidata ao resgate de
              // cobertura se o jogo inteiro ficar sem card.
              const current = rescueByMatch.get(match.id);
              if (
                !current ||
                penalty < current.penalty ||
                (penalty === current.penalty &&
                  (bestFrequencyBand(hits, games) >
                    bestFrequencyBand(current.card.hits, current.card.games) ||
                    (bestFrequencyBand(hits, games) ===
                      bestFrequencyBand(
                        current.card.hits,
                        current.card.games,
                      ) &&
                      (hits > current.card.hits ||
                        (hits === current.card.hits &&
                          card.playerName.localeCompare(
                            current.card.playerName,
                          ) < 0)))))
              ) {
                rescueByMatch.set(match.id, { card, penalty });
              }
              continue;
            }
            cards.set(id, card);
          }
        }
      }
    }
  }
  // Resgate de cobertura: só jogo do dia selecionado, ainda não
  // começado e sem nenhum card dentro dos tetos recebe a leitura
  // mais próxima deles — uma só, sem duplicar card existente.
  const matchesWithCards = new Set(
    [...cards.values()].map((card) => card.match.id),
  );
  for (const matchId of consideredMatchIds) {
    if (matchesWithCards.has(matchId)) continue;
    const rescue = rescueByMatch.get(matchId);
    if (rescue && !cards.has(rescue.card.id))
      cards.set(rescue.card.id, rescue.card);
  }
  return [...cards.values()]
    .sort(
      (a, b) =>
        // Faixa de frequência primeiro (2026-12-18: 7/10 por
        // último — aqui a faixa mínima é 8 pelo piso de 80%);
        // dentro da faixa, o critério atual intacto.
        bestFrequencyBand(b.hits, b.games) -
          bestFrequencyBand(a.hits, a.games) ||
        b.hits / Math.max(b.games, 1) - a.hits / Math.max(a.games, 1) ||
        b.hits - a.hits ||
        a.margin - b.margin ||
        b.avgScale - a.avgScale ||
        a.kickoff.localeCompare(b.kickoff) ||
        a.playerName.localeCompare(b.playerName),
    )
    .map(({ margin: _margin, avgScale: _avgScale, ...card }) => card);
}

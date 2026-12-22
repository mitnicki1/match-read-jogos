// Ações publicadas da conferência de escalação oficial (~1h antes
// do jogo): marca Banco, substitutos e formação confirmada.

import {
  defineAction,
  finishBackgroundRefresh,
  refreshStatus,
  refreshStatusSchema,
  startBackgroundRefresh,
  z,
} from "@hatch/space-sdk";
import { inArray } from "drizzle-orm";
import {
  matchKeyOf,
  minutesUntilKickoff,
  pruneStoredMatches,
  upsertMatches,
} from "../coleta-futebol/salvar-jogos";
import { matchInput, okResponse } from "../guardas/schemas";
import { type RejectedEntry } from "../guardas/trava-nomes";
import {
  CUP_RULE_PT,
  EFL_CUP_RULE_PT,
  ENTRY_RULE_PT,
  FORMATION_RULE_PT,
  GREEK_RULE_PT,
  NAME_GUARD_RULE_PT,
  SHOTS_ONLY_RULE_PT,
  STARTER_ONLY_RULE_PT,
} from "../prompts/regras-coleta";
import * as schema from "../schema";
import { nowInSaoPaulo } from "../shared";

const LINEUP_REFRESH_KEY = "lineups";

export const refreshLineups = defineAction({
    description:
      "Pre-match lineup check: for stored matches kicking off in about 1 hour that have not been confirmed yet, starts a background task that confirms the official XI (clubs' social media first, mirrored on SofaScore/UEFA, FotMob as fallback when SofaScore is blocked), rechecks every displayed candidate's situação against the official XI (a stale situação is not enough — the lesson of the 5 voided bets of 2026-12-12) and corrects unavailable players and replacements (promoting only who passes the full entry rule — situação, function x market and zeros; the lesionado/suspenso starter never shows, his substitute only if he himself passes, and a dúvida player shows marked and seal-less, and a player who starts on the bench in the official XI is only marked 'Banco' (unavailableReason 'banco') and stays in the list — never removed, nobody promoted in his place, no Regular seal and no yellow highlight — with who entered in his place identified from the official XI (same function/position) and embedded in his line's `substitute` with that player's starter-only average and sequence in the stat, shown below the benched player or sealed 'Provável substituto de X' when he already holds his own approved line there, and omitted when the identification is not confident; starters carry no mark), fills the appointed referee with his StatsHub card averages when the match still has none, and keeps the StatsHub averages already saved exactly as they are (saved matches are not redone by the 2026-12-13 starter-only order; only a player newly promoted or collected in this check gets starter-only numbers — last 10 starts in the competition, substitute appearances never counted); results are saved through saveLineupData. In the leagues with hidden markets only the displayed lists are rechecked/corrected (Chutes and Chutes a gol in Süper Lig and Coppa Italia; Chutes and Chutes de fora da área in Europa League; Chutes, Faltas cometidas and Faltas sofridas in EFL Cup; Chutes only in Super League Grécia, whose outside-box/tackles/fouls/dispossessed lists are not rechecked since 2026-12-18); stored hidden lists are kept exactly as saved, hidden.",
    request: z.object({}),
    response: z.object({ status: refreshStatusSchema, due: z.number() }),
    async handler(ctx) {
      await pruneStoredMatches(ctx);
      const db = ctx.db<typeof schema>();
      const now = nowInSaoPaulo();
      const rows = await db
        .select({
          league: schema.matches.league,
          date: schema.matches.date,
          kickoff: schema.matches.kickoff,
          homeTeam: schema.matches.homeTeam,
          awayTeam: schema.matches.awayTeam,
          lineupCheckedAt: schema.matches.lineupCheckedAt,
        })
        .from(schema.matches);
      // Due = kickoff in 45–75 minutes and the official-XI check has not
      // confirmed this match yet. A scheduler calls this every 15 minutes,
      // so each match is dispatched at ~75, ~60 and ~45 minutes before
      // kickoff until one check actually confirms the official XI and
      // saves it through saveLineupData.
      const due = rows.filter((r) => {
        if (r.lineupCheckedAt !== null) return false;
        const mins = minutesUntilKickoff(r.date, r.kickoff, now);
        return mins !== null && mins >= 45 && mins <= 75;
      });
      const current = await refreshStatus(ctx, LINEUP_REFRESH_KEY);
      if (due.length === 0 || current.running) {
        return { status: current, due: 0 };
      }
      const list = due
        .map((r) => `- ${r.league}: ${r.homeTeam} x ${r.awayTeam} — ${r.date} às ${r.kickoff}`)
        .join("\n");
      const status = await startBackgroundRefresh(ctx, LINEUP_REFRESH_KEY, {
        label: "escalações",
        expectsAction: "saveLineupData",
        timeoutMs: 5 * 60 * 1000,
        message: [
          "Confira a escalação OFICIAL dos jogos abaixo, que começam em cerca de 1 hora (horário de Brasília). A escalação oficial costuma sair primeiro nas redes sociais dos clubes — é lá que você confirma o XI oficial; o SofaScore (sofascore.com) e, nas competições europeias, a UEFA espelham essa escalação oficial logo em seguida e servem de conferência. Se o SofaScore não abrir por restrição (verificação do Cloudflare ou página bloqueada), sem problema: confira a escalação oficial no FotMob (fotmob.com), outro site confiável que também publica o XI oficial, ou direto nas redes sociais dos clubes e na UEFA.",
          "",
          "Jogos desta conferência:",
          list,
          "",
          "Para cada jogo:",
          "1. Chame a ação listMatches e localize o jogo já salvo no site, com as linhas atuais dos dois times (são elas que você vai corrigir, mantendo os números).",
          "2. Confirme o XI oficial nas redes sociais oficiais dos dois clubes (post de escalação) e confira no SofaScore (e na UEFA, se for competição europeia) — ou no FotMob, se o SofaScore estiver bloqueado.",
          FORMATION_RULE_PT,
          "FORMAÇÃO CONFIRMADA NESTA CONFERÊNCIA (obrigatório): a formação que vale é a do XI OFICIAL confirmado agora — se a fonte da escalação oficial publicar a formação de um time (ex.: '5-3-2'), salve ela em home.formation / away.formation substituindo a formação provável salva antes, e atualize o formationRole de cada linha salva (inclusive dentro do substitute e na lista dispossessed) para o papel do jogador nessa formação confirmada, no vocabulário da regra acima (zagueiro central de linha de três, zagueiro esquerdo/direito de linha de três, zagueiro de linha de quatro, interior esquerdo/direito, volante, ala, lateral). Se a fonte oficial não publicar a formação, mantenha a formation já salva exatamente como está (reenvie ela como veio no listMatches, ou null se não houver) e mantenha os formationRole já salvos — nunca invente formação nem papel. Formação e papel são campos internos do algoritmo: não viram texto novo na tela e não mudam nenhum número já salvo. É NESTA janela, com titulares e banco confirmados, que a camada de profundidade passa a valer (refino do usuário em 2026-12-13): o site cruza a formação confirmada com o contexto já salvo (posse média, chutes, chutes cedidos, domínio) para decidir se o jogo é parelho — sem nenhuma penalidade por profundidade, zagueiro de fundo desarma normalmente — ou se há diferença técnica clara, caso em que a lista exibida é reordenada silenciosamente dando prioridade aos mais adiantados do time dominado em desarmes e faltas cometidas (laterais, alas e às vezes pontas, além de volantes/interiores) e tirando prioridade e destaque do zagueiro central, em especial o central de linha de três. Por isso a formação confirmada e os papéis de quem é titular precisam estar certos nesta conferência.",
          ENTRY_RULE_PT,
          STARTER_ONLY_RULE_PT,
          NAME_GUARD_RULE_PT,
          "ESCOPO DA REGRA SÓ TITULAR NESTA CONFERÊNCIA (obrigatório): os jogos já salvos NÃO são refeitos por essa regra — as médias e sequências já salvas continuam exatamente como estão, mesmo que tenham sido coletadas contando jogos de reserva. A regra vale só para jogador NOVO coletado agora nesta conferência: quem for promovido para a lista, o substituto oficial cujos números forem buscados agora e quem entrar na lista de desarmado têm média e sequência só dos jogos em que foram TITULARES no campeonato da partida (filtro 'Escalação titular' / 'Só titular' junto do filtro do campeonato).",
          CUP_RULE_PT,
          SHOTS_ONLY_RULE_PT,
          EFL_CUP_RULE_PT,
          GREEK_RULE_PT,
          "3. Reconfira a SITUAÇÃO de CADA candidato salvo — inclusive os 6º–8º aprovados de desarmes/faltas, que não aparecem de início mas podem ser resgatados pelo confronto direto/contexto (nos campeonatos com mercado oculto, só os candidatos das estatísticas exibidas — chutes e chutes a gol em Süper Lig e Coppa Italia; chutes e chutes de fora da área na Europa League; chutes, faltas cometidas e faltas sofridas na EFL Cup; somente chutes na Super League Grécia —; as listas ocultas salvas ficam como estão, ocultas) — contra o XI oficial e os relacionados. NÃO corte desarmes/faltas para 5 linhas nesta conferência: o pool salvo continua com até 8 aprovados por time nesses mercados (mercados de chute exibidos, até 5); a tela mostra no máximo 5 — situação antiga não basta (foi assim que 5 apostas foram anuladas em 2026-12-12: Mokwa, Bülter, Hendriks, Bolin e Kosugi não entraram). Corrija as linhas salvas SOMENTE no que a escalação oficial mudar: jogador exibido que NÃO está no XI oficial nem entre os relacionados/banco está fora — se ele é um jogador aprovado normal, retire ele da lista de aprovados e promova o próximo que CUMPRA A REGRA DE ENTRADA inteira — em desarmes/faltas, primeiro os extras já salvos do pool de 8; só busque candidato novo além dos salvos se o pool ficar abaixo da cota do mercado (8 em desarmes/faltas, 5 nos chutes) (situação, função × mercado e zeros, acima) na mesma estatística, avaliando candidatos além dos já salvos nas tabelas do StatsHub filtradas pelo campeonato desta partida E pelo filtro só titular (os números de qualquer jogador promovido são só desse campeonato e só dos jogos em que ele foi titular nele, mesmo que ele tenha menos de 10 jogos de titular). Se ninguém mais aprovar, a lista fica com menos aprovados — não promova quem não cumpre a regra. Quem de fato entra no lugar dele no XI oficial é o substituto: se esse jogador indisponível seria candidato avaliado numa estatística, MANTENHA a linha dele com os números dele (o site não mostra o titular lesionado/suspenso; o substituto só aparece se ele mesmo cumprir a regra de entrada inteira, identificado como substituto, e a linha conta quantos indisponíveis foram ocultados) e preencha/atualize o campo substitute = { name, position, formationRole, average, sequence, unavailableReason } dessa linha com os dados do substituto oficial (números do StatsHub só dos jogos em que ele foi titular no campeonato, mesmo com poucos jogos de titular ou média baixa — a exceção do substituto continua valendo) e o campo unavailableReason dessa linha ('lesionado' ou 'suspenso', conforme o motivo do desfalque), sem criar linha separada para o substituto. Jogador exibido que está entre os relacionados mas começa no BANCO (fora do XI oficial) CONTINUA na lista exatamente como está — mesmos números, mesma vaga — só ganha a marca unavailableReason: 'banco' na linha dele (substituindo 'duvida', se houver): NÃO retire ele da lista e NÃO promova outro no lugar dele (decisão do usuário em 2026-12-13: 'Só marcar banco, sem tirar da lista'); o site mostra 'Banco' e tira o selo Regular e o destaque dele. QUEM ENTROU NO LUGAR (pedido do usuário em 2026-12-13, o detalhe que faltou): identifique no XI OFICIAL quem entrou no lugar dele — o titular da mesma função/posição — e preencha/atualize o campo substitute = { name, position (em português), formationRole, average, sequence, unavailableReason } da linha do jogador no banco com os dados desse jogador naquela estatística (números do StatsHub só dos jogos em que ele foi TITULAR no campeonato, últimos 10 como titular, mais recente primeiro — REGRA SÓ TITULAR — mesmo com poucos jogos de titular ou média baixa; unavailableReason do substitute é null quando ele é titular no XI oficial, o caso normal). O site mostra esse substituto abaixo do jogador no banco, com média e sequência, ou com o selo 'Provável substituto de X' se ele já estiver na lista daquela estatística — NÃO crie uma linha separada para ele e NÃO o promova a aprovado por isso. Se não der para identificar com segurança quem entrou no lugar (formação mudou, função repartida, fonte não deixa claro), marque só Banco, SEM substitute — nunca invente um substituto. Vale também para a lista dispossessed (com touchesAverage dentro do substitute, quando houver). Quem estiver no banco sendo o provável substituto embutido de um indisponível leva unavailableReason: 'banco' no próprio substitute, como antes. Jogador que estiver entre os TITULARES do XI oficial não recebe marca nenhuma: remova unavailableReason 'banco' ou 'duvida' da linha dele e, se ele tinha substitute por estar no banco, remova também esse substitute. Jogador em dúvida que entra no XI oficial perde a marca: remova o unavailableReason: 'duvida' da linha dele. Jogador em dúvida que fica fora do XI e dos relacionados vira indisponível: trate como lesionado/suspenso acima. Jogador que estava marcado como indisponível (linha com substitute) e aparece no XI oficial volta a ser candidato na própria linha: remova o campo substitute e o unavailableReason da linha dele (ele só continua exibido se cumprir a regra de entrada). Se o XI oficial confirmar as linhas e as situações atuais, salve o jogo sem alterações.",
          "4. NÃO mude nenhum número já salvo e NÃO refaça jogo salvo pela regra só titular: médias e sequências já salvas (só de jogos do campeonato da partida) continuam exatamente os do StatsHub já salvos, e a posição (position) de cada jogador também é mantida como já está salva (para um jogador promovido que ainda não tinha linha — e para quem entrou no lugar de um jogador marcado Banco, cujos números são coletados agora no campo substitute da linha do jogador no banco —, traga a posição dele do StatsHub junto com os números (só dos jogos como titular no campeonato), sempre em português por extenso — traduza se o StatsHub mostrar em inglês, inclusive as siglas de formação (RCDM, LCDM, LCB, RCB, LCM, RCM, LF, RF, LST, RST etc.), que nunca devem ser salvas como sigla); quem é titular, quem está fora e quem substitui quem vem só da escalação oficial (redes sociais dos clubes / SofaScore / UEFA). Se você reescrever o note do jogo, escreva-o todo em português.",
          "",
          "Ao terminar, chame a ação saveLineupData UMA vez, no mesmo formato do saveMatchData ({ matches: [{ league, date, kickoff, homeTeam, awayTeam, note, sourceUrl, referee, homeRoster: [elenco atual completo do mandante], awayRoster: [elenco atual completo do visitante], home: { shots, shotsOnTarget, shotsOutsideBox, tackles, foulsCommitted, foulsSuffered, dispossessed, formation (ex.: '5-3-2', ou null se a fonte não publicar a formação), context: { possessionPct, shotsForPerGame, shotsAgainstPerGame, foulsCommittedPerGame, foulsSufferedPerGame } }, away: { ..., formation, context: { possessionPct, shotsForPerGame, shotsAgainstPerGame, foulsCommittedPerGame, foulsSufferedPerGame } } }] }), incluindo SOMENTE os jogos cujo XI oficial você conseguiu confirmar de fato. Nos jogos só chutes, as estatísticas ocultas ficam fora do site: em Süper Lig e Coppa Italia mantenha shotsOutsideBox, tackles, foulsCommitted, foulsSuffered e dispossessed exatamente como já estão salvas (vazias ou não) e corrija apenas chutes e chutes a gol; na Europa League mantenha shotsOnTarget, tackles, foulsCommitted, foulsSuffered e dispossessed como salvas e corrija apenas chutes e chutes de fora da área. Na EFL Cup mantenha shotsOutsideBox, tackles e dispossessed exatamente como já estão salvas (vazias ou não) e corrija apenas chutes, faltas cometidas e faltas sofridas. Na Super League Grécia mantenha shotsOutsideBox, tackles, foulsCommitted, foulsSuffered e dispossessed exatamente como já estão salvas (vazias ou não) e corrija apenas chutes — sem mercado de faltas, desarmes nem chutes de fora da área nesse campeonato desde 2026-12-18. Nos demais jogos, corrija a lista dispossessed (vezes desarmado) com o mesmo critério das outras estatísticas, mantendo os números já salvos de quem continua e trazendo do StatsHub (só do campeonato da partida e só dos jogos como titular) os de quem for promovido agora. Mantenha o campo context de cada time (posse média, chutes por jogo, chutes cedidos por jogo e faltas cometidas/sofridas por jogo, que alimentam o bloco 'Domínio do confronto' e o filtro de faltas do selo Regular) exatamente como já está salvo — ele não muda com a escalação oficial. Mantenha também o campo referee como já está salvo; se ele estiver vazio e o árbitro já estiver oficialmente escalado a essa altura, preencha referee = { name, yellowPerGame, redPerGame, penaltiesPerGame } com o nome escalado e as médias de cartões/pênaltis da página do árbitro no StatsHub (nunca invente média de faltas do árbitro). Se a escalação oficial de um jogo ainda não tiver saído, NÃO inclua esse jogo — ele será conferido de novo na próxima rodada, mais perto do início. Não invente escalação: sem XI oficial publicado, o jogo fica de fora desta vez.",
        ].join("\n"),
      });
      return { status, due: due.length };
    },
});

export const saveLineupData = defineAction({
    description:
      "Saves the pre-match lineup check results: upserts the corrected matches and marks each one as lineup-checked so it is not dispatched again. Player lines accept the situação marks on `unavailableReason` — 'lesionado'/'suspenso'/'duvida' and 'banco' (2026-12-13: the player starts on the bench in the official XI; he stays in the list marked 'Banco' with his numbers, without the Regular seal or the yellow highlight, and is never removed or replaced for being benched; his line may carry an embedded `substitute` — who entered in his place in the official XI, with his own average and sequence in that stat, shown below him or sealed 'Provável substituto de X' when already listed there, omitted when not identifiable with confidence; the same 'banco' mark applies to an embedded substitute who is benched, and a starter's line carries no mark). Name guard (2026-12-18): include homeRoster/awayRoster (each team's full current roster) so names are validated before saving; hybrid/off-roster names and duplicate identical sequences are rejected and returned in `rejected` with the reason.",
    request: z.object({ matches: z.array(matchInput).min(1).max(20) }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      let saved = 0;
      let rejected: RejectedEntry[] = [];
      const status = await finishBackgroundRefresh(ctx, LINEUP_REFRESH_KEY, {
        data: args.matches,
        label: "escalações",
        save: async (list) => {
          const result = await upsertMatches(ctx, list, {
            rosterMode: "new-names",
          });
          saved = result.saved;
          rejected = result.rejected;
          const db = ctx.db<typeof schema>();
          const keys = list.map((m) => matchKeyOf(m));
          if (keys.length > 0) {
            await db
              .update(schema.matches)
              .set({ lineupCheckedAt: new Date() })
              .where(inArray(schema.matches.matchKey, keys));
          }
        },
      });
      void status;
      ctx.invalidateQueries();
      return { ok: true, saved, rejected };
    },
});

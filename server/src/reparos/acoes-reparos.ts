// Ações publicadas de reparo: campeonatos adicionados e árbitro.

import {
  defineAction,
  finishBackgroundRefresh,
  refreshStatus,
  refreshStatusSchema,
  startBackgroundRefresh,
  z,
} from "@hatch/space-sdk";
import { asc } from "drizzle-orm";
import { mergeReferee, refereeInput } from "./arbitro";
import {
  HIDDEN_FULL_BACK_FROM,
  hiddenFullBackInput,
  mergeHiddenFullBackShots,
} from "./laterais-escondidos";
import {
  CUP_RULE_PT,
  NAME_GUARD_RULE_PT,
  STARTER_ONLY_RULE_PT,
} from "../prompts/regras-coleta";
import { ADDED_LEAGUES, leagueRefreshKey } from "../coleta-futebol/ligas";
import { startMatchesPull } from "../coleta-futebol/pull-jogos";
import {
  isUpcoming,
  pruneStoredMatches,
} from "../coleta-futebol/salvar-jogos";
import { okResponse, type MatchInput } from "../guardas/schemas";
import * as schema from "../schema";
import { nowInSaoPaulo } from "../shared";

const REFEREE_REFRESH_KEY = "referee";
const HIDDEN_FULL_BACK_REFRESH_KEY = "laterais-escondidos";

export const refreshAddedCompetitions = defineAction({
    description:
      "Fires FIVE separate league-scoped pulls — one dedicated background task per competition, exactly like MLS and Liga MX were pulled — for the competitions added on 2026-12-13: Süper Lig, Super League Grécia, Saudi Pro League, Coppa Italia and EFL Cup. Each task pulls ONLY its own competition's matches in the window (today through the next 7 days) under all the current rules (all five stats — except Süper Lig and Coppa Italia, shots-only since the 2026-12-13 user orders: no tackles/fouls market and no shots-from-outside-the-box market there, so only Chutes and Chutes a gol (shots on target) are pulled/shown and no dispossessed/Confronto direto is collected, while EFL Cup keeps only shots, fouls committed and fouls suffered without shots on target, tackles or outside-box shots since 2026-12-15, and Super League Grécia keeps only shots without fouls committed, fouls suffered, tackles or shots from outside the box since 2026-12-18 (stored outside-box/tackles/fouls/dispossessed data preserved, hidden; no dispossessed/Confronto direto collected) — up to 8 approved per team in every displayed market (shot markets included since 2026-12-18), averages/sequences counting only that competition's games the player started — except the two cups (Coppa Italia and EFL Cup), whose sample comes from each team's main league (Serie A and Premier League respectively; lower-division teams use their own league) under the 2026-12-13 cup adaptation, since the cup-only sample emptied every list — situação/substitute/Banco marks, team context, referee, Confronto direto where Desarmes exists, Regular seal, yellow highlight) and saves incrementally through saveMatchData with its own `onlyLeague` guard, so no competition's pull can write another's matches or starve waiting behind the others. A competition with no match in the window simply saves nothing and stays ready for the next window. Returns the competitions whose pull was started.",
    request: z.object({}),
    response: z.object({ started: z.array(z.string()) }),
    async handler(ctx) {
      const started: string[] = [];
      for (const league of ADDED_LEAGUES) {
        await startMatchesPull(ctx, { league }, leagueRefreshKey(league));
        started.push(league);
      }
      return { started };
    },
});

export const refreshReferee = defineAction({
    description:
      "Backfills the appointed referee (name plus yellow/red cards and penalties per game from the StatsHub referee page — no fouls-per-game average exists there, cards are the strictness proxy) for stored matches that do not have one yet, since appointments often come out after the match was first pulled. The referee feeds the fouls markets' context filter (lenient under 3,0 yellows per game bars unless 9-de-10 frequency; strict over 4,5 releases the dominance/team-fouls barriers at 8-de-10 or more) and the discreet referee line at the top of the match page. Starts a background task for the earliest stored matches still missing a referee (`limit` caps how many matches one run covers, default 8), or for exactly one match when `date` + `homeTeam` + `awayTeam` are given; the task finds ONLY the appointed referee and his averages and saves each match immediately through saveRefereeData, which merges only the referee and leaves every saved player untouched. A match whose referee is not appointed yet is simply not saved by the task and stays queued for a later run.",
    request: z.object({
      limit: z.number().int().min(1).max(10).optional(),
      // Targeted mode: backfill exactly this stored match.
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      homeTeam: z.string().min(1).max(60).optional(),
      awayTeam: z.string().min(1).max(60).optional(),
    }),
    response: z.object({ status: refreshStatusSchema, queued: z.number() }),
    async handler(ctx, args) {
      await pruneStoredMatches(ctx);
      const db = ctx.db<typeof schema>();
      const now = nowInSaoPaulo();
      const rows = await db
        .select()
        .from(schema.matches)
        .orderBy(asc(schema.matches.date), asc(schema.matches.kickoff), asc(schema.matches.id));
      const targeted =
        args.date !== undefined && args.homeTeam !== undefined && args.awayTeam !== undefined;
      const missing = rows.filter((row) => {
        if (!isUpcoming(row.date, row.kickoff, now)) return false;
        if (
          targeted &&
          (row.date !== args.date ||
            row.homeTeam !== args.homeTeam ||
            row.awayTeam !== args.awayTeam)
        ) {
          return false;
        }
        const parsed = JSON.parse(row.payload) as {
          referee?: MatchInput["referee"];
        };
        return parsed.referee == null;
      });
      const batch = targeted ? missing.slice(0, 1) : missing.slice(0, args.limit ?? 8);
      const current = await refreshStatus(ctx, REFEREE_REFRESH_KEY);
      if (batch.length === 0 || current.running) {
        return { status: current, queued: 0 };
      }
      const brDate = (iso: string) => {
        const parts = iso.split("-");
        return `${parts[2] ?? ""}/${parts[1] ?? ""}/${parts[0] ?? ""}`;
      };
      const list = batch
        .map(
          (r) =>
            `- ${r.league}: ${r.homeTeam} x ${r.awayTeam} — ${brDate(r.date)} às ${r.kickoff} (date "${r.date}", kickoff "${r.kickoff}", homeTeam "${r.homeTeam}", awayTeam "${r.awayTeam}")${r.sourceUrl ? ` — página do jogo no StatsHub: ${r.sourceUrl}` : " — sem URL salva: localize a página deste jogo no StatsHub"}`,
        )
        .join("\n");
      const status = await startBackgroundRefresh(ctx, REFEREE_REFRESH_KEY, {
        label: "árbitro",
        expectsAction: "saveRefereeData",
        timeoutMs: 5 * 60 * 1000,
        message: [
          "Preencha o ÁRBITRO dos jogos abaixo, que já estão salvos no site de médias sem esse dado (a escala do árbitro costuma sair depois que o jogo já foi puxado). O árbitro alimenta o filtro dos mercados de faltas cometidas e sofridas: árbitro leniente, abaixo de 3,0 amarelos por jogo, barra o jogador salvo frequência excepcional de 9 de 10 ou mais; árbitro rigoroso, acima de 4,5 amarelos por jogo, libera as barreiras de domínio e de faltas dos times quando a frequência é 8 de 10 ou mais. Sem árbitro, a camada simplesmente não age.",
          "",
          "Jogos desta tarefa, nesta ordem (do mais próximo para o mais distante):",
          list,
          "",
          "SALVE JOGO A JOGO (obrigatório): assim que terminar UM jogo, chame a ação saveRefereeData IMEDIATAMENTE só com esse jogo, antes de começar o próximo. NÃO acumule para salvar tudo no fim — se a tarefa for interrompida, o que já foi salvo fica no site. Pode chamar saveRefereeData quantas vezes for preciso, uma por jogo.",
          "Para cada jogo: procure quem é o árbitro oficialmente escalado na página do jogo (StatsHub, SofaScore ou FotMob — nunca chute um nome). Com o nome, pegue as médias dele NA PÁGINA DO ÁRBITRO NO STATSHUB: amarelos por jogo, vermelhos por jogo e pênaltis por jogo quando o StatsHub publicar. NÃO existe média de faltas do árbitro na página do StatsHub — NÃO invente esse número: o cartão é o proxy da rigidez dele. NÃO puxe de novo nenhuma estatística de jogador nem o contexto dos times: já estão salvos e esta tarefa não mexe neles — ela adiciona SÓ o árbitro.",
          "Se o árbitro de um jogo ainda NÃO estiver definido, NÃO salve esse jogo (nem com nome chutado): siga para o próximo — ele entra numa próxima rodada, quando a escala sair. Se o árbitro estiver definido mas alguma média não for publicada, salve essa média como null.",
          "",
          "Formato de CADA chamada saveRefereeData (uma por jogo, logo que ele ficar pronto), usando league, date, kickoff, homeTeam e awayTeam EXATAMENTE como indicados na lista acima:",
          "{ matches: [{ league, date, kickoff, homeTeam, awayTeam, referee: { name, yellowPerGame, redPerGame, penaltiesPerGame } }] }",
        ].join("\n"),
      });
      return { status, queued: batch.length };
    },
});

export const saveRefereeData = defineAction({
    description:
      "Saves backfilled referees from the refreshReferee task: merges only the referee (name and card/penalty averages, field by field so a null never wipes a stored number for the same referee) into each stored match's payload, preserving every player list and team context exactly as saved. The task calls this once per finished match (incremental saving), so repeated calls during one run are expected. Matches no longer stored are skipped.",
    request: z.object({
      matches: z.array(refereeInput).min(1).max(20),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      let saved = 0;
      const status = await finishBackgroundRefresh(ctx, REFEREE_REFRESH_KEY, {
        data: args.matches,
        label: "árbitro",
        save: async (list) => {
          saved = await mergeReferee(ctx, list);
        },
      });
      void status;
      ctx.invalidateQueries();
      return { ok: true, saved };
    },
});


export const refreshHiddenFullBackShots = defineAction({
    description:
      "Targeted sweep of the hidden full-back/wing-back shots profile (user order 2026-12-21, 'Coloca oito de dez', for matches from Saturday 2026-12-26 onward): starts a background task over the earliest stored upcoming matches dated 2026-12-26 or later (`limit` caps how many, default 10) that evaluates EVERY current-roster lateral/ala of both teams in Chutes only — starter-only sequence in the match's competition (cup sample adaptation applies), last 10 starts most recent first, sequence mean 0.90–1.30, the 0.5 line cleared in at least 8 de 10 (80%, proportional in a shorter sequence), at most 3 zeros and never 3 zeros in a row, situação checked (lesionado/suspenso never enters, dúvida marked) and names validated against the full current roster — and saves each match immediately through saveHiddenFullBackShots, which merges only those Chutes lines into the stored payload (updating a line already saved, appending a missing one inside the up-to-8 quota) and leaves every other market, profile and match before 2026-12-26 untouched. Lists and Melhores keep their existing display rules; no new interface text.",
    request: z.object({
      limit: z.number().int().min(1).max(20).optional(),
    }),
    response: z.object({ status: refreshStatusSchema, queued: z.number() }),
    async handler(ctx, args) {
      await pruneStoredMatches(ctx);
      const db = ctx.db<typeof schema>();
      const now = nowInSaoPaulo();
      const rows = await db
        .select()
        .from(schema.matches)
        .orderBy(asc(schema.matches.date), asc(schema.matches.kickoff), asc(schema.matches.id));
      const batch = rows
        .filter(
          (row) =>
            row.date >= HIDDEN_FULL_BACK_FROM &&
            isUpcoming(row.date, row.kickoff, now),
        )
        .slice(0, args.limit ?? 10);
      const current = await refreshStatus(ctx, HIDDEN_FULL_BACK_REFRESH_KEY);
      if (batch.length === 0 || current.running) {
        return { status: current, queued: 0 };
      }
      const brDate = (iso: string) => {
        const parts = iso.split("-");
        return `${parts[2] ?? ""}/${parts[1] ?? ""}/${parts[0] ?? ""}`;
      };
      const list = batch
        .map((r) => {
          const parsed = JSON.parse(r.payload) as {
            home: MatchInput["home"];
            away: MatchInput["away"];
          };
          const savedNames = (team: MatchInput["home"]) =>
            team.shots.map((x) => x.name).join(", ") || "nenhum";
          return `- ${r.league}: ${r.homeTeam} x ${r.awayTeam} — ${brDate(r.date)} às ${r.kickoff} (date "${r.date}", kickoff "${r.kickoff}", homeTeam "${r.homeTeam}", awayTeam "${r.awayTeam}")${r.sourceUrl ? ` — página do jogo no StatsHub: ${r.sourceUrl}` : " — sem URL salva: localize a página deste jogo no StatsHub"}. Já salvos em Chutes: ${r.homeTeam}: ${savedNames(parsed.home)}; ${r.awayTeam}: ${savedNames(parsed.away)}.`;
        })
        .join("\n");
      const status = await startBackgroundRefresh(
        ctx,
        HIDDEN_FULL_BACK_REFRESH_KEY,
        {
          label: "laterais escondidos",
          expectsAction: "saveHiddenFullBackShots",
          timeoutMs: 5 * 60 * 1000,
          message: [
            "Varredura direcionada dos LATERAIS E ALAS ESCONDIDOS EM CHUTES nos jogos abaixo, que já estão salvos no site (ordem do usuário em 2026-12-21: 'Coloca oito de dez', jogos a partir de sábado 26/12/2026). NÃO recolete o jogo inteiro: nenhum outro mercado, nenhum outro perfil e nenhum jogo antes de 26/12/2026 entra nesta tarefa — só as linhas de CHUTES desse perfil, que o servidor mistura na lista já salva sem tocar no resto.",
            "",
            "Jogos desta tarefa, nesta ordem (do mais próximo para o mais distante):",
            list,
            "",
            STARTER_ONLY_RULE_PT,
            NAME_GUARD_RULE_PT,
            CUP_RULE_PT,
            "",
            "PERFIL EXATO (obrigatório): jogador do ELENCO ATUAL do time, posição/função LATERAL ou ALA (lateral direito/esquerdo ou ala direito/esquerdo — não ponta, não meia, não zagueiro; se a fonte mostrar ponta mas a função atual dele na formação for ala/lateral, salve a posição como Ala/Lateral com o lado e registre a divergência no seu relatório final; se atuar de ponta/meia, não é o perfil), mercado CHUTES, média da sequência entre 0,90 e 1,30 inclusive, linha 0,5 batida em pelo menos 8 de 10 (80% ou mais; sequência mais curta por ter menos jogos como titular exige pelo menos 7 jogos como titular e pelo menos 80% acima de 0,5 — 6 de 7, 7 de 8, 8 de 9), no máximo 3 zeros e nunca 3 zeros seguidos. A sequência é só dos últimos jogos como TITULAR no campeonato da partida, até 10, mais recente primeiro (REGRA SÓ TITULAR acima; em Coppa Italia/EFL Cup vale a ADAPTAÇÃO DE COPA). Média é a média dessa sequência.",
            "VARREDURA COMPLETA (obrigatório): em cada jogo, abra a página do jogo no StatsHub, aba Jogadores > Tabelas, filtro do campeonato da partida, Casa + Fora, filtro 'Escalação titular'/'Só titular' ativado, estatística CHUTES ordenada pela MÉD, e desça o ranking dos DOIS times além do top 5 avaliando TODOS os laterais/alas do elenco atual de cada time — não só os nomes já salvos em Chutes nem só os titulares prováveis. Quem já está salvo em Chutes e cumpre o perfil entra na chamada também (o servidor atualiza a linha sem duplicar); quem está salvo mas NÃO cumpre o perfil de 8 de 10 não vai na chamada (a linha salva fica guardada e a tela decide pelas regras existentes).",
            "SITUAÇÃO E ELENCO (obrigatório): valide cada nome contra o elenco atual completo do time (TRAVA DE NOME acima — envie homeRoster e awayRoster completos em cada chamada) e confira a situação para o jogo no SofaScore ou, se bloqueado, no FotMob/clube: lesionado ou suspenso NÃO entra; dúvida entra com unavailableReason: 'duvida'; disponível entra sem marca. Nunca invente sequência, média, posição ou situação: se o filtro só titular não existir para chutes ou um time não der para varrer, salve esse jogo com as listas que conseguiu validar (pode ser vazia) e registre exatamente o que faltou no seu relatório final.",
            "SALVE JOGO A JOGO (obrigatório): assim que terminar UM jogo, chame a ação saveHiddenFullBackShots IMEDIATAMENTE só com esse jogo, antes de começar o próximo — inclusive quando NENHUM lateral/ala dos dois times cumprir o perfil (homeShots e awayShots vazios, com os elencos): o jogo conta como conferido. Leia o campo rejected da resposta: linha rejeitada não entrou; corrija nome/elenco se for o caso e reenvie o jogo; registre as rejeições e os quase-aprovados (quem ficou fora só por 7 de 10, só por média fora de 0,90–1,30, só por zeros ou por lesão/suspensão, com sequência/média/frequência) no seu relatório final.",
            "",
            "Formato de CADA chamada saveHiddenFullBackShots (uma por jogo), usando league, date, kickoff, homeTeam e awayTeam EXATAMENTE como indicados na lista acima:",
            "{ matches: [{ league, date, kickoff, homeTeam, awayTeam, homeRoster: [elenco atual completo do mandante], awayRoster: [elenco atual completo do visitante], homeShots: [{ name, position (em português, ex.: 'Lateral esquerdo' ou 'Ala direito'), formationRole (ou null), average (média da sequência), sequence (últimos jogos como titular no campeonato, mais recente primeiro, até 10), unavailableReason: 'duvida' ou null }], awayShots: [idem] }] }",
          ].join("\n"),
        },
      );
      return { status, queued: batch.length };
    },
});

export const saveHiddenFullBackShots = defineAction({
    description:
      "Saves the hidden full-back/wing-back Chutes lines collected by refreshHiddenFullBackShots: validates each line on the server (lateral/ala position, at least 7 starter games, sequence mean 0.90–1.30, 0.5 line cleared in at least 8 de 10, at most 3 zeros and never 3 in a row, no lesionado/suspenso/banco mark, name against the full current roster) and merges only those lines into each stored match's Chutes list — updating a name already saved, appending a missing one inside the up-to-8 quota — preserving every other market and number exactly as saved. Matches dated before 2026-12-26 or no longer stored are skipped; rejected lines come back in `rejected` with the reason.",
    request: z.object({
      matches: z.array(hiddenFullBackInput).min(1).max(20),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      let saved = 0;
      let rejected: Awaited<
        ReturnType<typeof mergeHiddenFullBackShots>
      >["rejected"] = [];
      const status = await finishBackgroundRefresh(
        ctx,
        HIDDEN_FULL_BACK_REFRESH_KEY,
        {
          data: args.matches,
          label: "laterais escondidos",
          save: async (list) => {
            const result = await mergeHiddenFullBackShots(ctx, list);
            saved = result.saved;
            rejected = result.rejected;
          },
        },
      );
      void status;
      ctx.invalidateQueries();
      return { ok: true, saved, rejected };
    },
});

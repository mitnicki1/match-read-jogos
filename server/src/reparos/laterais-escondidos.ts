// Reparo dos laterais/alas escondidos em Chutes: merge só das
// linhas desse perfil no jogo já salvo.

import { z, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import { isRemovedLeague } from "../coleta-futebol/ligas";
import { matchKeyOf } from "../coleta-futebol/salvar-jogos";
import { playerLine, type MatchInput } from "../guardas/schemas";
import {
  guardTeamLines,
  nameTokens,
  type RejectedEntry,
} from "../guardas/trava-nomes";
import * as schema from "../schema";

// Método dos escondidos apertado (ordem do usuário, 2026-12-21:
// "Coloca oito de dez", jogos a partir de sábado 2026-12-26):
// lateral/ala em Chutes com média da sequência 0,90–1,30, linha
// 0,5 batida em pelo menos 8 de 10 (80%, mesma proporção em
// sequência mais curta) e no máximo 3 zeros não fica escondido
// nos jogos de 26/12 em diante. A coleta geral futura já salva
// esse perfil pela REGRA DE ENTRADA; este reparo garante os
// jogos de 26/12 em diante que já estavam salvos quando a ordem
// chegou, sem recoletar o jogo inteiro nem tocar em outro
// mercado, outro perfil ou jogo anterior a 26/12.
export const HIDDEN_FULL_BACK_FROM = "2026-12-26";

const rosterNames = z.array(z.string().min(1).max(80)).max(60).optional();

export const hiddenFullBackInput = z.object({
  league: z.string().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kickoff: z.string().min(1).max(12),
  homeTeam: z.string().min(1).max(60),
  awayTeam: z.string().min(1).max(60),
  homeRoster: rosterNames,
  awayRoster: rosterNames,
  // Só as linhas do perfil escondido de cada time (lista vazia
  // quando a varredura não achou ninguém — o jogo conta como
  // conferido mesmo assim).
  homeShots: z.array(playerLine).max(8),
  awayShots: z.array(playerLine).max(8),
});

type HiddenFullBackInput = z.infer<typeof hiddenFullBackInput>;
type PlayerLine = MatchInput["home"]["shots"][number];

function isFullBackOrWingBack(position: string | null | undefined): boolean {
  if (!position) return false;
  const pos = position
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return pos.includes("lateral") || /\bala\b/.test(pos);
}

// O perfil exato, conferido no servidor antes de gravar: a tarefa
// coleta, mas quem decide se a linha entra é esta conta — nome
// fora do perfil, sequência curta, média fora da faixa,
// frequência abaixo de 8 de 10, zeros demais ou situação
// lesionado/suspenso/banco não entra e volta em `rejected`.
function profileRejection(line: PlayerLine): string | null {
  if (!isFullBackOrWingBack(line.position)) {
    return "fora do perfil: posição não é lateral nem ala";
  }
  if (
    line.unavailableReason === "lesionado" ||
    line.unavailableReason === "suspenso" ||
    line.unavailableReason === "banco"
  ) {
    return `fora do perfil: situação ${line.unavailableReason} não entra como aprovado`;
  }
  const games = line.sequence.length;
  if (games < 7) {
    return "fora do perfil: sequência com menos de 7 jogos como titular";
  }
  const hits = line.sequence.filter((v) => v > 0.5).length;
  if (hits * 10 < games * 8) {
    return `fora do perfil: ${hits} de ${games} acima de 0,5, abaixo de 8 de 10`;
  }
  const sum = line.sequence.reduce((total, v) => total + v, 0);
  if (sum * 10 < games * 9 || sum * 10 > games * 13) {
    return "fora do perfil: média da sequência fora de 0,90–1,30";
  }
  const zeros = line.sequence.filter((v) => v === 0).length;
  if (zeros > 3) {
    return "fora do perfil: mais de 3 zeros na sequência";
  }
  for (let i = 0; i + 2 < games; i += 1) {
    if (
      line.sequence[i] === 0 &&
      line.sequence[i + 1] === 0 &&
      line.sequence[i + 2] === 0
    ) {
      return "fora do perfil: 3 zeros seguidos na sequência";
    }
  }
  return null;
}

// Merge das linhas do perfil na lista de Chutes já salva:
// nome que já está na lista é atualizado com a linha coletada,
// nome novo entra se a cota de 8 aprovados/time ainda tiver
// vaga; todo o resto do payload fica exatamente como estava.
function mergeShots(
  stored: PlayerLine[],
  incoming: PlayerLine[],
  teamName: string,
  rejected: RejectedEntry[],
): PlayerLine[] {
  const out = [...stored];
  let accepted = 0;
  for (const line of incoming) {
    const reason = profileRejection(line);
    if (reason) {
      rejected.push({ team: teamName, market: "shots", name: line.name, reason });
      continue;
    }
    const mean =
      line.sequence.reduce((total, v) => total + v, 0) / line.sequence.length;
    const clean: PlayerLine = {
      name: line.name,
      position: line.position ?? null,
      formationRole: line.formationRole ?? null,
      average: Math.round(mean * 1000) / 1000,
      sequence: line.sequence,
      unavailableReason: line.unavailableReason ?? null,
    };
    const key = nameTokens(clean.name).join(" ");
    const existing = out.findIndex(
      (x) => nameTokens(x.name).join(" ") === key,
    );
    if (existing >= 0) {
      out[existing] = { ...out[existing], ...clean };
      accepted += 1;
    } else if (out.length < 8) {
      out.push(clean);
      accepted += 1;
    } else {
      rejected.push({
        team: teamName,
        market: "shots",
        name: line.name,
        reason: "cota de 8 aprovados por time em Chutes já completa",
      });
    }
  }
  // Sem linha aceita, a lista salva fica exatamente como estava.
  return accepted > 0 ? out.sort((a, b) => b.average - a.average) : out;
}

export async function mergeHiddenFullBackShots(
  ctx: Ctx,
  list: HiddenFullBackInput[],
): Promise<{ saved: number; rejected: RejectedEntry[] }> {
  const db = ctx.db<typeof schema>();
  let saved = 0;
  const rejected: RejectedEntry[] = [];
  for (const item of list) {
    if (item.date < HIDDEN_FULL_BACK_FROM) continue;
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
    // Trava de nome/elenco (2026-12-18): as linhas novas passam
    // pelo mesmo guarda da coleta geral, com o elenco atual
    // completo de cada time; sem elenco, nome novo não entra.
    const guardShots = (
      lines: PlayerLine[],
      teamName: string,
      roster: string[] | undefined,
    ) =>
      guardTeamLines(
        {
          shots: lines,
          shotsOutsideBox: [],
          tackles: [],
          foulsCommitted: [],
          foulsSuffered: [],
          dispossessed: [],
        },
        teamName,
        roster,
        rejected,
        { requireRoster: true },
      ).shots;
    const homeShots = mergeShots(
      parsed.home.shots,
      guardShots(item.homeShots, item.homeTeam, item.homeRoster),
      item.homeTeam,
      rejected,
    );
    const awayShots = mergeShots(
      parsed.away.shots,
      guardShots(item.awayShots, item.awayTeam, item.awayRoster),
      item.awayTeam,
      rejected,
    );
    const payload = JSON.stringify({
      home: { ...parsed.home, shots: homeShots },
      away: { ...parsed.away, shots: awayShots },
      referee: parsed.referee ?? null,
    });
    await db
      .update(schema.matches)
      .set({ payload, updatedAt: new Date() })
      .where(eq(schema.matches.matchKey, key));
    saved += 1;
  }
  return { saved, rejected };
}

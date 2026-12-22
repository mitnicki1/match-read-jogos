// Helpers puros compartilhados entre tela (client/src) e servidor
// (server/src/actions.ts) — deduplicação da limpeza clean code
// (2026-12-21), sem mudar regra, texto, número ou dado salvo.
// Mora em server/src porque é o único lugar que os dois lados
// alcançam com os tsconfigs atuais: o cliente inclui server/src e
// importa daqui; o servidor tem rootDir em server/ e não importa
// de client/src (TS6059). Nada aqui pode importar runtime do
// servidor, banco ou SDK: só função pura, para o bundle da tela
// carregar apenas estes helpers.

// Chave de comparação de nome (jogador/time): sem espaços das
// pontas, minúsculas. Era redefinida em best.ts, dentro de
// nbaRankedPlayers e como trim().toLowerCase() repetido na tela e
// no servidor; a fórmula é exatamente a mesma para todo nome.
// Não confundir com as normalizações mais fortes que continuam
// próprias: teamKey (App.tsx, acentos e prefixos de clube),
// nameTokens/ticketNameKey (actions.ts, tokens e acentos) e
// positionBand (football.ts).
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

// Horário salvo do jogo ("14h30", "12h", "8h30"): hora e minuto
// separados, ou null quando o formato não é reconhecido — quem
// chama decide o que fazer com o ilegível (rótulo mantém o texto
// salvo; "encerrado"/"começou" não marca no escuro; servidor
// mantém o jogo). A regex era repetida em 4 lugares da tela e no
// kickoffMinutes do servidor, sempre a mesma; hora/minuto vêm
// como escritos (ex.: "14h99" continua 14 e 99 no rótulo), sem
// normalizar para minutos totais e voltar.
export function parseKickoff(
  kickoff: string,
): { hour: number; minute: number } | null {
  const m = /^(\d{1,2})h(\d{2})?$/.exec(kickoff.trim());
  if (!m) return null;
  return { hour: Number(m[1]), minute: m[2] ? Number(m[2]) : 0 };
}

// O mesmo horário em minutos desde a meia-noite, ou null se
// ilegível.
export function kickoffMinutesOf(kickoff: string): number | null {
  const parsed = parseKickoff(kickoff);
  return parsed ? parsed.hour * 60 + parsed.minute : null;
}

// "Agora" em America/Sao_Paulo, o fuso em que as datas e os
// horários salvos dos jogos estão escritos: data de hoje
// (YYYY-MM-DD) e minutos desde a meia-noite. Era nowSaoPaulo na
// tela e nowInSaoPaulo no servidor, corpo idêntico nos dois.
export function nowInSaoPaulo(): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: hour * 60 + (Number.isFinite(minute) ? minute : 0),
  };
}

// Campeonatos com mercados ocultos / amostra de copa: os nomes
// (com aliases) eram listados na tela (algorithms/football.ts,
// visibleStats/CUP_LEAGUES) e de novo no servidor (coleta e
// preservação do dado oculto em actions.ts), item a item iguais
// nos cinco conjuntos. A regra de cada um continua comentada nos
// dois lugares de uso; aqui mora só a lista, uma vez. A tela
// monta Set a partir daqui e o servidor testa includes/`in`
// sobre a mesma lista/mapa, como antes.
export const SHOTS_ONLY_LEAGUE_NAMES = [
  "Europa League",
  "Süper Lig",
  "Coppa Italia",
] as const;

export const SHOTS_ON_TARGET_LEAGUE_NAMES = [
  "Süper Lig",
  "Coppa Italia",
] as const;

export const EFL_CUP_LEAGUE_NAMES = [
  "EFL Cup",
  "Carabao Cup",
  "Copa da Liga Inglesa",
] as const;

export const GREEK_LEAGUE_NAMES = [
  "Super League Grécia",
  "Campeonato Grego",
  "Greek Super League",
  "Super League Greece",
] as const;

// Copas cuja amostra vem da liga principal do time: chave é o
// nome salvo da copa (a tela só usa as chaves, CUP_LEAGUES) e o
// valor é a liga principal de referência da coleta.
export const CUP_SAMPLE_LEAGUES = {
  "Coppa Italia": "Serie A",
  "EFL Cup": "Premier League",
} as const;

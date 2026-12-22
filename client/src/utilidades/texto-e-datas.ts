import { kickoffMinutesOf, nameKey, nowInSaoPaulo, parseKickoff } from "../../../server/src/shared";
import { type SportId } from "../algorithms/core";
import { type Match } from "../algorithms/football";

export type Sport = SportId;

// League names are shown by their own competition name (user request,
// 2026-12-10): LaLiga, Serie A, Brasileirão, Libertadores, Champions —
// not generic translations like "Campeonato Espanhol" or "Campeonato
// Italiano". The stored name stays the key for grouping and for the
// shots-only rule above; only the displayed label changes.
export const LEAGUE_LABELS: Record<string, string> = {
  "Champions League": "Champions",
  "Europa League": "Europa League",
  "Premier League": "Premier League",
  LaLiga: "LaLiga",
  "Serie A": "Serie A",
  Libertadores: "Libertadores",
  "Copa Libertadores": "Libertadores",
  Brasileirão: "Brasileirão",
  Brasileirao: "Brasileirão",
  "Campeonato Brasileiro": "Brasileirão",
  "Ligue 1": "Ligue 1",
  Bundesliga: "Bundesliga",
  MLS: "MLS",
  "Major League Soccer": "MLS",
  "Liga MX": "Liga MX",
  "Liga BBVA MX": "Liga MX",
  "Campeonato Mexicano": "Liga MX",
  "Süper Lig": "Süper Lig",
  "Campeonato Turco": "Süper Lig",
  "Super League Grécia": "Super League Grécia",
  "Campeonato Grego": "Super League Grécia",
  "Greek Super League": "Super League Grécia",
  "Saudi Pro League": "Saudi Pro League",
  "Campeonato Saudita": "Saudi Pro League",
  "Carabao Cup": "EFL Cup",
  "Copa da Liga Inglesa": "EFL Cup",
  Championship: "Championship",
  "FA Cup": "FA Cup",
  "EFL Cup": "EFL Cup",
  "Coppa Italia": "Coppa Italia",
  "DFB-Pokal": "DFB-Pokal",
  "Coupe de France": "Coupe de France",
};

export function leagueLabel(league: string): string {
  return LEAGUE_LABELS[league] ?? league;
}

// Country shown next to the league name in the Claro 2 layout
// (approved 2026-12-17), keyed by the displayed label.
export const LEAGUE_COUNTRIES: Record<string, string> = {
  "Premier League": "Inglaterra",
  Championship: "Inglaterra",
  "FA Cup": "Inglaterra",
  "EFL Cup": "Inglaterra",
  "Serie A": "Itália",
  "Coppa Italia": "Itália",
  LaLiga: "Espanha",
  "Ligue 1": "França",
  "Coupe de France": "França",
  Bundesliga: "Alemanha",
  "DFB-Pokal": "Alemanha",
  Brasileirão: "Brasil",
  Libertadores: "América do Sul",
  Champions: "Europa",
  "Europa League": "Europa",
  MLS: "Estados Unidos",
  "Liga MX": "México",
  "Süper Lig": "Turquia",
  "Super League Grécia": "Grécia",
  "Saudi Pro League": "Arábia Saudita",
};

export function leagueCountry(league: string): string | null {
  return LEAGUE_COUNTRIES[leagueLabel(league)] ?? null;
}

// The user's favorite teams (stated 2026-12-09): their names read
// bold in the match list, and their matches start starred in the
// Favoritos filter. The star on each match can be toggled; the
// choice is kept on the device (see favOverrides in App).
export const FAVORITE_TEAMS = new Set([
  "crystal palace",
  "juventus",
  "milan",
  "sunderland",
  "real sociedad",
  "real betis",
  "liverpool",
  "psg",
  "paris saint-germain",
  "paris saint germain",
]);

export function isFavoriteTeam(name: string): boolean {
  return FAVORITE_TEAMS.has(teamKey(displayTeamName(name)));
}

// Stored kickoff ("14h30") in the prototype's clock form ("14:30").
export function kickoffLabel(kickoff: string): string {
  const parsed = parseKickoff(kickoff);
  if (!parsed) return kickoff;
  const hour = String(parsed.hour).padStart(2, "0");
  const minute = String(parsed.minute).padStart(2, "0");
  return `${hour}:${minute}`;
}

// Team-name standardization (UX review, 2026-12-10): the same club can
// arrive under variant names from different pulls — "AC Milan" and
// "Milan" are the same team and produced a duplicated match card. The
// display name is canonicalized here, and the normalized key below is
// what deduplication compares.
export const TEAM_DISPLAY_ALIASES: Record<string, string> = {
  "ac milan": "Milan",
  milan: "Milan",
  "inter milan": "Inter",
  internazionale: "Inter",
  "man utd": "Manchester United",
  "man united": "Manchester United",
  "man city": "Manchester City",
  spurs: "Tottenham",
};

export function teamKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^(ac|fc|afc|sc|as|ss|us)\s+/, "")
    .replace(/\s+(fc|sc)$/, "")
    .replace(/\s+/g, " ");
}

export function displayTeamName(name: string): string {
  const key = nameKey(name);
  return TEAM_DISPLAY_ALIASES[key] ?? name.trim();
}

// Deduplicate the match list: two rows with the same source URL are the
// same fixture saved twice (e.g. "Milan x Sunderland" and "AC Milan x
// Sunderland" pointing at one StatsHub page). Without a source URL, the
// fallback key is date + normalized team names. The most recently saved
// row wins — a later pull of the same fixture supersedes the earlier
// one (the clean Napoli x Milan save carries positions the older
// Napoli x AC Milan save lacks, and judging Rafa Marín on the stale
// position-less line hid his value profile) — keeping the fixture's
// place in the list; no stored row is deleted, this only cleans what
// the list shows.
export function dedupeMatches(list: Match[]): Match[] {
  const indexByKey = new Map<string, number>();
  const out: Match[] = [];
  for (const m of list) {
    const key = m.sourceUrl
      ? `url:${m.sourceUrl}`
      : `${m.date}|${teamKey(m.homeTeam)}|${teamKey(m.awayTeam)}`;
    const existingIndex = indexByKey.get(key);
    if (existingIndex === undefined) {
      indexByKey.set(key, out.length);
      out.push(m);
    } else if (
      Date.parse(m.updatedAt) > Date.parse(out[existingIndex]?.updatedAt ?? "")
    ) {
      out[existingIndex] = m;
    }
  }
  return out;
}


export const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function dateLabel(iso: string): string {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const dd = String(d).padStart(2, "0");
  const mm = String(m).padStart(2, "0");
  return `${WEEKDAYS[date.getDay()] ?? ""}, ${dd}/${mm}`;
}

export function todaySaoPaulo(): string {
  return nowInSaoPaulo().date;
}

// A match that already happened is marked "Encerrado" on its card (user
// request, 2026-12-13: "Você vai marcar como encerrado os que já
// aconteceram"). There is no stored full-time data, so the mark appears
// about 2 hours after the saved kickoff (America/Sao_Paulo) — enough for
// the match to have ended. A match not started yet, or still in
// progress, gets no mark; an unparseable kickoff is never marked on a
// guess.
export function isFinishedMatch(
  m: Match,
  now: { date: string; minutes: number },
): boolean {
  if (m.date < now.date) return true;
  if (m.date > now.date) return false;
  const kickoffMinutes = kickoffMinutesOf(m.kickoff);
  if (kickoffMinutes === null) return false;
  return kickoffMinutes + 120 <= now.minutes;
}

// Labels for the day strip (Claro 2 layout, approved 2026-12-17):
// "Hoje" / "Amanhã" / weekday name on the first line, "qui 17 dez"
// under it — with breathing room and no game count.
export const WEEKDAYS_FULL = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];
export const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
export const MONTHS_FULL = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function parseIsoDate(iso: string): Date {
  const [y = 1970, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayStripLabel(iso: string, compact = false): string {
  const today = todaySaoPaulo();
  if (iso === today) return "Hoje";
  const diff =
    Math.round(
      (parseIsoDate(iso).getTime() - parseIsoDate(today).getTime()) / 86_400_000,
    ) || 0;
  const date = parseIsoDate(iso);
  // Compact strip (many days, e.g. the NBA's 8): "Amanhã" clips in
  // its narrow cell, so tomorrow reads as its weekday like the rest.
  if (diff === 1 && !compact) return "Amanhã";
  if (compact) {
    const short = WEEKDAYS[date.getDay()] ?? "";
    return short ? short[0]?.toUpperCase() + short.slice(1) : iso;
  }
  return WEEKDAYS_FULL[date.getDay()] ?? iso;
}

export function dayStripSub(iso: string, compact = false): string {
  const date = parseIsoDate(iso);
  if (compact) return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()] ?? ""}`;
  return `${WEEKDAYS[date.getDay()] ?? ""} ${date.getDate()} ${MONTHS_SHORT[date.getMonth()] ?? ""}`;
}

// "Quinta, 17 de dezembro" — the date at the top of the list.
// "Hoje · quinta, 17 de dezembro" — a linha do dia da lista, como no
// protótipo Jogo Final 2.
export function dayLineLabel(iso: string): string {
  const full = fullDateLabel(iso);
  const lower = full.charAt(0).toLowerCase() + full.slice(1);
  const label = dayStripLabel(iso);
  return label === "Hoje" || label === "Amanhã" ? `${label} · ${lower}` : full;
}

export function fullDateLabel(iso: string): string {
  const date = parseIsoDate(iso);
  return `${WEEKDAYS_FULL[date.getDay()] ?? ""}, ${date.getDate()} de ${MONTHS_FULL[date.getMonth()] ?? ""}`;
}

// Deep link for a match (UX review, 2026-12-10): the open match lives in
// the ?jogo=<id> query param, so the browser back button and a reload
// land on the same match. The in-page "← Jogos" button stays as the
// explicit way back.
export function matchIdFromUrl(): number | null {
  try {
    const raw = new URLSearchParams(window.location.search).get("jogo");
    if (raw === null) return null;
    const n = Number(raw);
    // 0 is the NBA example game (served, never stored).
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

export function sportFromUrl(): Sport | null {
  try {
    const raw = new URLSearchParams(window.location.search).get("esporte");
    return raw === "nba" || raw === "futebol" ? raw : null;
  } catch {
    return null;
  }
}

export function writeMatchUrl(id: number | null, sport: Sport) {
  try {
    const url = new URL(window.location.href);
    if (id === null) url.searchParams.delete("jogo");
    else url.searchParams.set("jogo", String(id));
    if (sport === "nba") url.searchParams.set("esporte", "nba");
    else url.searchParams.delete("esporte");
    // A antiga aba Bingo (?aba=bingo) não existe mais: quem monta o
    // bingo é o usuário, no bilhete dele (2026-12-17).
    url.searchParams.delete("aba");
    window.history.pushState(null, "", url);
  } catch {
    // History unavailable in this webview: the in-page back button and
    // the state below still carry the navigation.
  }
}

export const FOCUS_RING =
  "focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

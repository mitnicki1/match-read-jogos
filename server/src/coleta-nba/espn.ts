// Coleta NBA na API pública da ESPN: jogos, elencos e game logs.

import { z } from "@hatch/space-sdk";
import { nbaPlayer, nbaStats } from "../guardas/schemas";
import { kickoffMinutesOf } from "../shared";

// ---------------------------------------------------------------------
// NBA real collection (user request, 2026-12-17: "O padrão que há no
// futebol, você vai colocar na NBA, os dias, os jogos, etc, pode
// começar a puxar todos os jogos disponíveis, todas as médias de
// jogadores"). Deterministic pull from ESPN's public JSON API —
// tested live on 2026-12-17: scoreboard per day, team roster (with
// injury status), team statistics (avgPoints) and each athlete's
// game log (regular season, most recent first) all return the
// current 2026-27 season. The window mirrors football: today
// through 7 days ahead, America/Sao_Paulo dates/times. Every game in
// the window is saved with both teams' rotation players (up to 15
// per team, ranked by minutes in their last 10 appearances) and one
// last-10 sequence per market — since 2026-12-19 including the
// Melhores-only personal fouls (ESPN `fouls`/PF) and free throws
// made (made side of `freeThrowsMade-freeThrowsAttempted`), read
// from the same game-log line, verified live that day; 2-point
// attempts/made derive from FG minus 3PT, exactly as published. ESPN's roster injury status
// maps Out -> "lesionado" (pinned at the top of his team) and
// Day-To-Day -> "duvida" (stays in the ranking, marked). No
// probable substitute is identified by the source, so none is
// invented: the unavailable card simply carries no arrow row.
// Games save day by day (today first) so the list fills in
// progressively, and the example game disappears as soon as the
// first real day lands.
const ESPN_NBA_API =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const ESPN_NBA_WEB_API =
  "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        // ESPN's API answers 403 to header-less requests from the
        // runtime egress; a browser user-agent is required.
        "user-agent":
          "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`ESPN respondeu ${response.status} para ${url}`);
    }
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

// Bounded-concurrency map: the pull reads hundreds of game logs and
// must neither serialize them (minutes) nor fire them all at once.
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        const item = items[index] as T;
        results[index] = await fn(item);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

export function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// An ESPN tip-off instant (UTC) as the site's stored shape:
// America/Sao_Paulo calendar date + "21h30" kickoff string.
function saoPauloDateKickoff(instant: Date): { date: string; kickoff: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = get("minute");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    kickoff: minute === "00" ? `${hour}h` : `${hour}h${minute}`,
  };
}

type NbaFixture = {
  eventId: string;
  date: string;
  kickoff: string;
  homeTeamId: string;
  awayTeamId: string;
  homeTeam: string;
  awayTeam: string;
  sourceUrl: string | null;
};

// Every NBA game whose America/Sao_Paulo date falls in the window.
// ESPN buckets its scoreboard by US date, so the buckets around the
// window are read and each tip-off is converted before filtering.
export async function fetchNbaFixtures(
  today: string,
  days: number,
): Promise<NbaFixture[]> {
  const endDate = addDaysIso(today, days - 1);
  const buckets: string[] = [];
  for (let offset = -1; offset <= days; offset += 1) {
    buckets.push(addDaysIso(today, offset).replaceAll("-", ""));
  }
  const scoreboards = await mapPool(buckets, 4, (bucket) =>
    fetchJson(`${ESPN_NBA_API}/scoreboard?dates=${bucket}`),
  );
  const byEvent = new Map<string, NbaFixture>();
  for (const board of scoreboards) {
    for (const rawEvent of asArray(asRecord(board).events)) {
      const event = asRecord(rawEvent);
      const eventId = asString(event.id);
      const tipoff = asString(event.date);
      if (!eventId || !tipoff || byEvent.has(eventId)) continue;
      const when = saoPauloDateKickoff(new Date(tipoff));
      if (when.date < today || when.date > endDate) continue;
      const competition = asRecord(asArray(event.competitions)[0]);
      const competitors = asArray(competition.competitors).map(asRecord);
      const home = competitors.find((c) => c.homeAway === "home");
      const away = competitors.find((c) => c.homeAway === "away");
      if (!home || !away) continue;
      const teamOf = (competitor: JsonRecord) => {
        const team = asRecord(competitor.team);
        return {
          id: asString(team.id) ?? asString(competitor.id) ?? "",
          name:
            asString(team.shortDisplayName) ??
            asString(team.name) ??
            asString(team.displayName) ??
            "",
        };
      };
      const homeTeam = teamOf(home);
      const awayTeam = teamOf(away);
      if (!homeTeam.id || !awayTeam.id || !homeTeam.name || !awayTeam.name) {
        continue;
      }
      const summaryLink = asArray(event.links)
        .map(asRecord)
        .find((link) => asArray(link.rel).includes("summary"));
      byEvent.set(eventId, {
        eventId,
        date: when.date,
        kickoff: when.kickoff,
        homeTeamId: homeTeam.id,
        awayTeamId: awayTeam.id,
        homeTeam: homeTeam.name,
        awayTeam: awayTeam.name,
        sourceUrl: asString(summaryLink?.href),
      });
    }
  }
  return [...byEvent.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (kickoffMinutesOf(a.kickoff) ?? 0) - (kickoffMinutesOf(b.kickoff) ?? 0),
  );
}

const NBA_POSITION_PT: Record<string, string> = {
  G: "Armador",
  F: "Ala",
  C: "Pivô",
};

type NbaCollectedPlayer = {
  player: z.infer<typeof nbaPlayer>;
  // The athlete's full name from his own ESPN roster record: the
  // saved name is the short form ("J. Williams"), expanded to this
  // full name only when the short form collides with another
  // athlete in the window (name guard, 2026-12-18) — never invented,
  // it is the same roster record the sequence came from.
  fullName: string;
  athleteId: string;
  recentMinutes: number;
  games: number;
};

export type NbaTeamCollected = {
  pointsPerGame: number | null;
  players: (z.infer<typeof nbaPlayer> & {
    fullName: string;
    athleteId: string;
  })[];
};

// One game of an athlete's ESPN game log, already in the saved
// shape: the market numbers of that game (seven game-page markets
// plus the Melhores-only fouls/free throws made) plus the minutes he
// played in it (NaN when ESPN does not publish a number there —
// minutes are then omitted, never guessed as 0).
type NbaGameLine = {
  date: string;
  minutes: number;
  stats: Record<keyof z.infer<typeof nbaStats>, number>;
};

// Every regular-season game line of one athlete from his ESPN game
// log, most recent first — the single source both the collection
// (last 10) and the minutes backfill (exact window match against a
// saved sequence) read, so stats and minutes always come from the
// same game line and can never drift apart. Returns null when the
// log does not carry the expected columns.
async function fetchNbaGameLines(
  athleteId: string,
): Promise<NbaGameLine[] | null> {
  const log = asRecord(
    await fetchJson(`${ESPN_NBA_WEB_API}/athletes/${athleteId}/gamelog`),
  );
  const names = asArray(log.names).map((n) => asString(n) ?? "");
  const indexOf = (name: string) => names.indexOf(name);
  const minutesAt = indexOf("minutes");
  const fgAt = indexOf("fieldGoalsMade-fieldGoalsAttempted");
  const threeAt = indexOf("threePointFieldGoalsMade-threePointFieldGoalsAttempted");
  const reboundsAt = indexOf("totalRebounds");
  const assistsAt = indexOf("assists");
  const pointsAt = indexOf("points");
  // Melhores-only markets (2026-12-19): personal fouls and free
  // throws made, from the same published line.
  const foulsAt = indexOf("fouls");
  const freeThrowsAt = indexOf("freeThrowsMade-freeThrowsAttempted");
  if (
    [
      minutesAt,
      fgAt,
      threeAt,
      reboundsAt,
      assistsAt,
      pointsAt,
      foulsAt,
      freeThrowsAt,
    ].includes(-1)
  ) {
    return null;
  }
  const eventDates = asRecord(log.events);
  const rawLines: { date: string; stats: string[] }[] = [];
  for (const rawSeason of asArray(log.seasonTypes)) {
    const season = asRecord(rawSeason);
    if (!String(season.displayName ?? "").includes("Regular Season")) continue;
    for (const rawCategory of asArray(season.categories)) {
      for (const rawLine of asArray(asRecord(rawCategory).events)) {
        const line = asRecord(rawLine);
        const eventId = asString(line.eventId) ?? "";
        const gameDate =
          asString(asRecord(eventDates[eventId]).gameDate) ?? "";
        rawLines.push({
          date: gameDate,
          stats: asArray(line.stats).map((s) => String(s ?? "")),
        });
      }
    }
  }
  rawLines.sort((a, b) => b.date.localeCompare(a.date));
  const pair = (value: string | undefined): [number, number] => {
    const [made = "0", attempted = "0"] = (value ?? "").split("-");
    return [Number(made) || 0, Number(attempted) || 0];
  };
  const int = (value: string | undefined) => Number(value) || 0;
  return rawLines.map((l) => ({
    date: l.date,
    minutes: Number(l.stats[minutesAt]),
    stats: {
      points: int(l.stats[pointsAt]),
      assists: int(l.stats[assistsAt]),
      rebounds: int(l.stats[reboundsAt]),
      threeAttempts: pair(l.stats[threeAt])[1],
      twoAttempts: pair(l.stats[fgAt])[1] - pair(l.stats[threeAt])[1],
      threeMade: pair(l.stats[threeAt])[0],
      twoMade: pair(l.stats[fgAt])[0] - pair(l.stats[threeAt])[0],
      personalFouls: int(l.stats[foulsAt]),
      freeThrowsMade: pair(l.stats[freeThrowsAt])[0],
    },
  }));
}

export const NBA_MARKET_KEYS = [
  "points",
  "assists",
  "rebounds",
  "threeAttempts",
  "twoAttempts",
  "threeMade",
  "twoMade",
  "personalFouls",
  "freeThrowsMade",
] as const;

// One athlete's last-10 sequences from his ESPN game log (regular
// season only, most recent first), with the minutes of those same
// games aligned index by index. Returns null when he has not
// played this season — no sequence is invented for him. Minutes
// are omitted (undefined) when any of the 10 games has no published
// minutes number, instead of inventing one.
async function fetchNbaPlayerLog(
  athleteId: string,
): Promise<{
  stats: z.infer<typeof nbaStats>;
  minutes: number[] | undefined;
  recentMinutes: number;
  games: number;
} | null> {
  const lines = await fetchNbaGameLines(athleteId);
  if (!lines) return null;
  const last10 = lines.slice(0, 10);
  if (last10.length === 0) return null;
  const stats = Object.fromEntries(
    NBA_MARKET_KEYS.map((key) => [key, last10.map((l) => l.stats[key])]),
  ) as z.infer<typeof nbaStats>;
  const minutes = last10.map((l) => l.minutes);
  const minutesKnown = minutes.every((m) => Number.isFinite(m));
  return {
    stats,
    minutes: minutesKnown ? minutes : undefined,
    recentMinutes:
      minutes.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0) /
      minutes.length,
    games: lines.length,
  };
}

// One team's payload: points per game plus its rotation players
// (up to 15, most minutes in their last 10 appearances first),
// each with the last-10 sequences (seven game-page markets plus
// the Melhores-only fouls/free throws made) and his situação.
export async function fetchNbaTeam(teamId: string): Promise<NbaTeamCollected> {
  const [rosterRaw, statisticsRaw] = await Promise.all([
    fetchJson(`${ESPN_NBA_API}/teams/${teamId}/roster`),
    fetchJson(`${ESPN_NBA_API}/teams/${teamId}/statistics`).catch(() => null),
  ]);
  let pointsPerGame: number | null = null;
  const categories = asArray(
    asRecord(asRecord(asRecord(statisticsRaw).results).stats).categories,
  );
  for (const rawCategory of categories) {
    for (const rawStat of asArray(asRecord(rawCategory).stats)) {
      const stat = asRecord(rawStat);
      if (stat.name === "avgPoints" && typeof stat.value === "number") {
        pointsPerGame = Math.round(stat.value * 10) / 10;
      }
    }
  }
  const athletes = asArray(asRecord(rosterRaw).athletes).map(asRecord);
  const collected = await mapPool(
    athletes,
    12,
    async (athlete): Promise<NbaCollectedPlayer | null> => {
      const athleteId = asString(athlete.id);
      const name = asString(athlete.shortName) ?? asString(athlete.displayName);
      const fullName = asString(athlete.displayName) ?? name;
      if (!athleteId || !name || !fullName) return null;
      const log = await fetchNbaPlayerLog(athleteId).catch(() => null);
      if (!log) return null;
      const positionAbbr = asString(asRecord(athlete.position).abbreviation);
      const injuryStatus = asString(
        asRecord(asArray(athlete.injuries)[0]).status,
      );
      return {
        fullName,
        athleteId,
        recentMinutes: log.recentMinutes,
        games: log.games,
        player: {
          name,
          position: positionAbbr
            ? (NBA_POSITION_PT[positionAbbr] ?? null)
            : null,
          stats: log.stats,
          // Minutes of the same games as the sequences, aligned
          // index by index (absent only when ESPN publishes no
          // minutes number for one of those games).
          ...(log.minutes ? { minutes: log.minutes } : {}),
          unavailableReason:
            injuryStatus === "Out"
              ? "lesionado"
              : injuryStatus === "Day-To-Day"
                ? "duvida"
                : null,
        },
      };
    },
  );
  const players = collected
    .filter((entry): entry is NbaCollectedPlayer => entry !== null)
    // An unavailable end-of-bench player is not pinned at the top of
    // his team (nor counted on the list card): only rotation-level
    // absences (15+ minutes in his last 10 appearances) enter.
    .filter(
      (entry) =>
        entry.player.unavailableReason !== "lesionado" ||
        entry.recentMinutes >= 15,
    )
    .sort(
      (a, b) =>
        b.recentMinutes - a.recentMinutes || b.games - a.games,
    )
    .slice(0, 15)
    .map((entry) => ({
      ...entry.player,
      fullName: entry.fullName,
      athleteId: entry.athleteId,
    }));
  return { pointsPerGame, players };
}

// Short names ("J. Williams") that belong to more than one athlete
// across the window's rosters — same team or different teams. Those
// players are saved under their full roster name so two different
// players never share one saved name (name guard, 2026-12-18);
// everyone else keeps the short form exactly as before. Roster
// records only: no game logs are read for this scan, and a team
// whose roster fetch fails simply contributes no collisions.
export async function fetchNbaCollidingShortNames(
  teamIds: string[],
): Promise<Set<string>> {
  const owners = new Map<string, Set<string>>();
  await mapPool(teamIds, 6, async (teamId) => {
    try {
      const rosterRaw = await fetchJson(
        `${ESPN_NBA_API}/teams/${teamId}/roster`,
      );
      for (const rawAthlete of asArray(asRecord(rosterRaw).athletes)) {
        const athlete = asRecord(rawAthlete);
        const athleteId = asString(athlete.id);
        const shortName =
          asString(athlete.shortName) ?? asString(athlete.displayName);
        if (!athleteId || !shortName) continue;
        const set = owners.get(shortName) ?? new Set<string>();
        set.add(athleteId);
        owners.set(shortName, set);
      }
    } catch {
      // No roster, no collision knowledge for this team this run.
    }
  });
  return new Set(
    [...owners.entries()]
      .filter(([, ids]) => ids.size > 1)
      .map(([shortName]) => shortName),
  );
}

// Trava de nome/elenco: valida cada nome salvo contra o elenco
// atual do time (futebol e NBA).

import { z } from "@hatch/space-sdk";
import { NBA_MARKET_KEYS } from "../coleta-nba/espn";
import { nbaPlayer, rejectedEntry, type MatchInput } from "./schemas";

// ---------------------------------------------------------------------
// Name guard (user order, 2026-12-18: "Faz favor de fazer uma limpa
// geral, isso não pode acontecer"). Hybrid names were saved by
// collection tasks — a first name from one player glued to the
// surname (and sequence) of another (Guilherme Antunes for Alexis
// Antunes, Fırat Kol for Ali Yavuz Kol) — and players from old
// squads / wrong teams sat in the lists. From now on every save
// validates each name against the team's CURRENT roster, which the
// collection task sends with the match (homeRoster/awayRoster, see
// NAME_GUARD_RULE_PT):
// - exact roster match: saved with the roster's spelling;
// - initial + surname or surname only: expanded to the full name
//   ONLY when the roster has exactly one candidate; with several
//   candidates the original initial/surname form is kept as sent —
//   a first name is never invented;
// - full name whose surname belongs to a roster player but whose
//   first name differs: hybrid, rejected;
// - name with no roster match at all (old squad / wrong team):
//   rejected, when the roster sent is a full squad (a short list
//   cannot prove absence, so it only expands unique candidates);
// - duplicate identical sequence (same team, same market, 4+ games)
//   or the same name twice in one list: the later entry is
//   rejected — the hybrid-duplicate shape (two names, one sequence).
// Rejections never fail the whole save: the rest lands and the
// response's `rejected` list carries team/market/name/reason so the
// task can fix the name against the roster and re-send. Omitting
// the roster does not bypass the guard: on a collection save every
// line of a team without a full current roster is rejected as
// unvalidated. The one exception is an internal re-save of names
// already stored for that match (the lineup check correcting
// situação on stored lines): those pass without a roster, but any
// NEW name in that save still needs the roster to enter. The NBA ESPN pull needs no roster: each
// name comes from the athlete's own roster record, and colliding
// short names are expanded to that record's full name in
// pullNbaMatches; a manual NBA save goes through the same guard.
export type RejectedEntry = z.infer<typeof rejectedEntry>;
type GuardPlayerLine = MatchInput["home"]["shots"][number];

export function nameTokens(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((t) => t.length > 0);
}

const SURNAME_PARTICLES = new Set([
  "da", "de", "do", "dos", "das", "del", "della", "di", "el", "al",
  "van", "von", "der", "den", "ten", "le", "la", "bin", "ben",
]);

function resolveAgainstRoster(
  name: string,
  roster: string[] | undefined,
  minFullRoster: number,
): { ok: true; name: string } | { ok: false; reason: string } {
  if (!roster || roster.length === 0) return { ok: true, name };
  const tokens = nameTokens(name);
  if (tokens.length === 0) return { ok: false, reason: "nome vazio" };
  const entries = roster
    .map((raw) => ({ raw, tokens: nameTokens(raw) }))
    .filter((e) => e.tokens.length > 0);
  const key = tokens.join(" ");
  const exact = entries.find((e) => e.tokens.join(" ") === key);
  if (exact) return { ok: true, name: exact.raw };
  const fullRoster = roster.length >= minFullRoster;
  const last = tokens[tokens.length - 1] ?? "";
  const endsWith = (entry: string[], suffix: string[]) =>
    suffix.length <= entry.length &&
    suffix.every((t, i) => entry[entry.length - suffix.length + i] === t);
  // Initial + surname ("A. Cisse", "E. Codjo"): expand only on a
  // unique roster candidate whose first name starts with that
  // initial and whose remaining name carries the surname tokens.
  if ((tokens[0]?.length ?? 0) === 1 && tokens.length >= 2) {
    const surname = tokens.slice(1);
    const candidates = entries.filter(
      (e) =>
        (e.tokens[0]?.startsWith(tokens[0] ?? "") ?? false) &&
        surname.every((t) => e.tokens.slice(1).includes(t)),
    );
    if (candidates.length === 1 && candidates[0]) {
      return { ok: true, name: candidates[0].raw };
    }
    if (candidates.length > 1) return { ok: true, name };
    return fullRoster
      ? {
          ok: false,
          reason: "inicial+sobrenome sem candidato no elenco atual do time",
        }
      : { ok: true, name };
  }
  // Surname only ("Ilie", "Da Cunha", "El Ouahdi"): same rule.
  if (
    tokens.length === 1 ||
    (tokens.length >= 2 && SURNAME_PARTICLES.has(tokens[0] ?? ""))
  ) {
    const candidates = entries.filter(
      (e) => e.tokens.length > tokens.length && endsWith(e.tokens, tokens),
    );
    if (candidates.length === 1 && candidates[0]) {
      return { ok: true, name: candidates[0].raw };
    }
    if (candidates.length > 1) return { ok: true, name };
    return fullRoster
      ? { ok: false, reason: "sobrenome sem candidato no elenco atual do time" }
      : { ok: true, name };
  }
  // Full name: same first name + same surname as a roster player
  // (middle-name difference) resolves to the roster spelling;
  // surname of a roster player with a different first name is the
  // hybrid shape and is rejected; no surname in the roster at all
  // is an old-squad / wrong-team name and is rejected.
  const surnameMatches = entries.filter(
    (e) => e.tokens[e.tokens.length - 1] === last,
  );
  const firstMatches = surnameMatches.filter(
    (e) => e.tokens[0] === tokens[0],
  );
  if (firstMatches.length === 1 && firstMatches[0]) {
    return { ok: true, name: firstMatches[0].raw };
  }
  if (firstMatches.length > 1) return { ok: true, name };
  if (surnameMatches.length > 0) {
    return {
      ok: false,
      reason:
        "nome híbrido: sobrenome de jogador do elenco com primeiro nome diferente",
    };
  }
  return fullRoster
    ? { ok: false, reason: "jogador fora do elenco atual do time" }
    : { ok: true, name };
}

export type GuardOptions = {
  // Collection save: a missing/incomplete roster rejects every
  // line instead of skipping validation.
  requireRoster?: boolean;
  // Names already stored for this match/team (lineup check
  // re-save): they pass without a roster; new names do not.
  knownNames?: Set<string>;
};

function guardPlayerLines(
  lines: GuardPlayerLine[],
  team: string,
  market: string,
  roster: string[] | undefined,
  rejected: RejectedEntry[],
  opts?: GuardOptions,
): GuardPlayerLine[] {
  const out: GuardPlayerLine[] = [];
  const seenNames = new Set<string>();
  const seenSequences = new Map<string, string>();
  const rosterUsable = roster !== undefined && roster.length >= 18;
  for (const line of lines) {
    if (
      opts?.requireRoster &&
      !rosterUsable &&
      !opts.knownNames?.has(nameTokens(line.name).join(" "))
    ) {
      rejected.push({
        team,
        market,
        name: line.name,
        reason:
          "elenco atual do time não enviado ou incompleto: nome não validado não entra",
      });
      continue;
    }
    const resolved = resolveAgainstRoster(line.name, roster, 18);
    if (!resolved.ok) {
      rejected.push({ team, market, name: line.name, reason: resolved.reason });
      continue;
    }
    const name = resolved.name;
    const tokenKey = nameTokens(name).join(" ");
    if (seenNames.has(tokenKey)) {
      rejected.push({
        team,
        market,
        name: line.name,
        reason: "duplicado: mesmo jogador duas vezes na mesma lista",
      });
      continue;
    }
    // Identical sequence + average as another player in the same
    // team/market is the hybrid-duplicate shape (one player's
    // numbers under two names). Short sequences (under 4 games)
    // coincide legitimately, so they never trigger it.
    const seqKey = `${line.sequence.join("/")}|${line.average}`;
    const seqOwner = seenSequences.get(seqKey);
    if (line.sequence.length >= 4 && seqOwner !== undefined) {
      rejected.push({
        team,
        market,
        name: line.name,
        reason: `duplicado: sequência idêntica à de ${seqOwner} no mesmo time/mercado`,
      });
      continue;
    }
    seenNames.add(tokenKey);
    if (line.sequence.length >= 4) seenSequences.set(seqKey, name);
    let substitute = line.substitute ?? null;
    if (substitute) {
      const sub =
        opts?.requireRoster &&
        !rosterUsable &&
        !opts.knownNames?.has(nameTokens(substitute.name).join(" "))
          ? {
              ok: false as const,
              reason:
                "elenco atual do time não enviado ou incompleto: nome não validado não entra",
            }
          : resolveAgainstRoster(substitute.name, roster, 18);
      if (sub.ok) {
        substitute = { ...substitute, name: sub.name };
      } else {
        rejected.push({
          team,
          market,
          name: substitute.name,
          reason: `substituto rejeitado: ${sub.reason}`,
        });
        substitute = null;
      }
    }
    out.push({ ...line, name, substitute });
  }
  return out;
}

export function guardTeamLines(
  team: MatchInput["home"],
  teamName: string,
  roster: string[] | undefined,
  rejected: RejectedEntry[],
  opts?: GuardOptions,
): MatchInput["home"] {
  const guard = (lines: GuardPlayerLine[] | undefined, market: string) =>
    guardPlayerLines(lines ?? [], teamName, market, roster, rejected, opts);
  return {
    ...team,
    shots: guard(team.shots, "shots"),
    shotsOnTarget: guard(team.shotsOnTarget, "shotsOnTarget"),
    shotsOutsideBox: guard(team.shotsOutsideBox, "shotsOutsideBox"),
    tackles: guard(team.tackles, "tackles"),
    foulsCommitted: guard(team.foulsCommitted, "foulsCommitted"),
    foulsSuffered: guard(team.foulsSuffered, "foulsSuffered"),
    dispossessed: guard(team.dispossessed, "dispossessed"),
  };
}

export function guardNbaPlayers(
  players: z.infer<typeof nbaPlayer>[],
  team: string,
  roster: string[] | undefined,
  rejected: RejectedEntry[],
  opts?: GuardOptions,
): z.infer<typeof nbaPlayer>[] {
  const out: z.infer<typeof nbaPlayer>[] = [];
  const seenNames = new Set<string>();
  const seenStats = new Map<string, string>();
  const rosterUsable = roster !== undefined && roster.length >= 12;
  for (const player of players) {
    if (opts?.requireRoster && !rosterUsable) {
      rejected.push({
        team,
        market: "nba",
        name: player.name,
        reason:
          "elenco atual do time não enviado ou incompleto: nome não validado não entra",
      });
      continue;
    }
    const resolved = resolveAgainstRoster(player.name, roster, 12);
    if (!resolved.ok) {
      rejected.push({
        team,
        market: "nba",
        name: player.name,
        reason: resolved.reason,
      });
      continue;
    }
    const name = resolved.name;
    const tokenKey = nameTokens(name).join(" ");
    if (seenNames.has(tokenKey)) {
      rejected.push({
        team,
        market: "nba",
        name: player.name,
        reason: "duplicado: mesmo jogador duas vezes no mesmo time",
      });
      continue;
    }
    const statsKey = NBA_MARKET_KEYS.map(
      (k) => player.stats[k]?.join("/") ?? "-",
    ).join("|");
    const statsOwner = seenStats.get(statsKey);
    if (player.stats.points.length >= 4 && statsOwner !== undefined) {
      rejected.push({
        team,
        market: "nba",
        name: player.name,
        reason: `duplicado: sequências idênticas às de ${statsOwner} no mesmo time`,
      });
      continue;
    }
    seenNames.add(tokenKey);
    if (player.stats.points.length >= 4) seenStats.set(statsKey, name);
    let substitute = player.substitute ?? null;
    if (substitute) {
      const sub =
        opts?.requireRoster && !rosterUsable
          ? {
              ok: false as const,
              reason:
                "elenco atual do time não enviado ou incompleto: nome não validado não entra",
            }
          : resolveAgainstRoster(substitute.name, roster, 12);
      if (sub.ok) {
        substitute = { ...substitute, name: sub.name };
      } else {
        rejected.push({
          team,
          market: "nba",
          name: substitute.name,
          reason: `substituto rejeitado: ${sub.reason}`,
        });
        substitute = null;
      }
    }
    out.push({ ...player, name, substitute });
  }
  return out;
}

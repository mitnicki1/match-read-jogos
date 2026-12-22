// Normalização de posição (inglês -> português) e das linhas de
// jogador/time na gravação e na leitura.

import { type MatchInput } from "./schemas";

// Positions must always read in Portuguese on the site (user request,
// 2026-12-10): depending on the browsing session, StatsHub lists a
// player's position in English ("Centre-Back", "Attacking Midfield",
// "LW") in some matches and in Portuguese in others, which left the
// match pages mixing both languages. Every position is normalized
// through this map — at save time and again at read time, so rows
// already stored in English are displayed in Portuguese too.
//
// The first version of this map covered only the simple codes (CB, CDM,
// ST…), and the user reported the mix was still there (2026-12-10:
// "Você corrigiu mas não todos né? Tá misturado inglês com português"):
// the stored rows actually use the COMPOUND formation codes — LCB, RCB,
// LCDM, RCDM, LCM, RCM, LF, RF, LST, RST (hundreds of lines) — which the
// old map missed entirely. The map below covers every StatsHub
// formation code and English wording, and `translatePositionFallback`
// decomposes any remaining all-caps code or English phrase by side +
// function, so no English position survives normalization. Values that
// are already Portuguese pass through unchanged.
const POSITION_PT: Record<string, string> = {
  goalkeeper: "Goleiro",
  gk: "Goleiro",
  keeper: "Goleiro",
  "centre back": "Zagueiro",
  "center back": "Zagueiro",
  "central defender": "Zagueiro",
  cb: "Zagueiro",
  "left centre back": "Zagueiro esquerdo",
  "left center back": "Zagueiro esquerdo",
  "left central defender": "Zagueiro esquerdo",
  lcb: "Zagueiro esquerdo",
  "right centre back": "Zagueiro direito",
  "right center back": "Zagueiro direito",
  "right central defender": "Zagueiro direito",
  rcb: "Zagueiro direito",
  "left back": "Lateral esquerdo",
  lb: "Lateral esquerdo",
  "right back": "Lateral direito",
  rb: "Lateral direito",
  "left wing back": "Ala esquerdo",
  lwb: "Ala esquerdo",
  "right wing back": "Ala direito",
  rwb: "Ala direito",
  wingback: "Ala",
  "wing back": "Ala",
  defender: "Defensor",
  "full back": "Lateral",
  fullback: "Lateral",
  "defensive midfielder": "Volante",
  "defensive midfield": "Volante",
  "holding midfielder": "Volante",
  dm: "Volante",
  cdm: "Volante",
  "central defensive midfielder": "Volante",
  "centre defensive midfielder": "Volante",
  "left defensive midfielder": "Volante esquerdo",
  ldm: "Volante esquerdo",
  "right defensive midfielder": "Volante direito",
  rdm: "Volante direito",
  "left central defensive midfielder": "Volante esquerdo",
  lcdm: "Volante esquerdo",
  "right central defensive midfielder": "Volante direito",
  rcdm: "Volante direito",
  "central midfielder": "Meia central",
  cm: "Meia central",
  "left central midfielder": "Meia central esquerdo",
  lcm: "Meia central esquerdo",
  "right central midfielder": "Meia central direito",
  rcm: "Meia central direito",
  midfielder: "Meia",
  midfield: "Meia",
  "attacking midfielder": "Meia ofensivo",
  "attacking midfield": "Meia ofensivo",
  am: "Meia ofensivo",
  cam: "Meia ofensivo",
  "central attacking midfielder": "Meia ofensivo",
  "left attacking midfielder": "Meia ofensivo esquerdo",
  lam: "Meia ofensivo esquerdo",
  "right attacking midfielder": "Meia ofensivo direito",
  ram: "Meia ofensivo direito",
  "left midfielder": "Meia esquerdo",
  lm: "Meia esquerdo",
  "right midfielder": "Meia direito",
  rm: "Meia direito",
  "left winger": "Ponta esquerda",
  "left wing": "Ponta esquerda",
  lw: "Ponta esquerda",
  "right winger": "Ponta direita",
  "right wing": "Ponta direita",
  rw: "Ponta direita",
  winger: "Ponta",
  "centre forward": "Centroavante",
  "center forward": "Centroavante",
  cf: "Centroavante",
  striker: "Centroavante",
  st: "Centroavante",
  "left striker": "Centroavante esquerdo",
  lst: "Centroavante esquerdo",
  "right striker": "Centroavante direito",
  rst: "Centroavante direito",
  "second striker": "Segundo atacante",
  ss: "Segundo atacante",
  forward: "Atacante",
  fw: "Atacante",
  "left forward": "Atacante esquerdo",
  lf: "Atacante esquerdo",
  "right forward": "Atacante direito",
  rf: "Atacante direito",
};

// Last-resort translation for a position the map does not know: an
// all-caps formation code is decomposed into side (leading L/R) +
// function suffix, and an English phrase is matched by its keywords.
// Returns null when nothing matches (the value is presumably already
// Portuguese and is kept as-is by the caller).
function translatePositionFallback(raw: string, key: string): string | null {
  const trimmed = raw.trim();
  if (/^[A-Z]{2,4}$/.test(trimmed)) {
    const side = trimmed.startsWith("L")
      ? ({ m: "esquerdo", f: "esquerda" } as const)
      : trimmed.startsWith("R")
        ? ({ m: "direito", f: "direita" } as const)
        : null;
    const base = side ? trimmed.slice(1) : trimmed;
    const bases: [string, string, "m" | "f"][] = [
      ["WB", "Ala", "m"],
      ["CB", "Zagueiro", "m"],
      ["DM", "Volante", "m"],
      ["CM", "Meia central", "m"],
      ["AM", "Meia ofensivo", "m"],
      ["ST", "Centroavante", "m"],
      ["B", "Lateral", "m"],
      ["W", "Ponta", "f"],
      ["M", "Meia", "m"],
      ["F", "Atacante", "m"],
      ["S", "Atacante", "m"],
    ];
    for (const [suffix, noun, gender] of bases) {
      if (base === suffix) return side ? `${noun} ${side[gender]}` : noun;
    }
    return null;
  }
  const sideM = key.includes("left") ? "esquerdo" : key.includes("right") ? "direito" : null;
  const sideF = key.includes("left") ? "esquerda" : key.includes("right") ? "direita" : null;
  const withSide = (noun: string, side: string | null) => (side ? `${noun} ${side}` : noun);
  if (key.includes("goalkeeper") || key.includes("keeper")) return "Goleiro";
  if (key.includes("wing back") || key.includes("wingback")) return withSide("Ala", sideM);
  if (key.includes("centre back") || key.includes("center back") || key.includes("central defender"))
    return withSide("Zagueiro", sideM);
  if (key.includes("midfield")) {
    if (key.includes("defensive") || key.includes("holding")) return withSide("Volante", sideM);
    if (key.includes("attacking")) return withSide("Meia ofensivo", sideM);
    if (key.includes("central") || key.includes("centre") || key.includes("center"))
      return withSide("Meia central", sideM);
    return withSide("Meia", sideM);
  }
  if (key.includes("back")) return withSide("Lateral", sideM);
  if (key.includes("defender") || key.includes("defence") || key.includes("defense")) return "Defensor";
  if (key.includes("wing")) return withSide("Ponta", sideF);
  if (key.includes("striker")) return withSide("Centroavante", sideM);
  if (key.includes("forward")) return withSide("Atacante", sideM);
  return null;
}

function normalizePosition(position: string | null | undefined): string | null | undefined {
  if (!position) return position;
  const trimmed = position.trim();
  // Placeholders the pull sometimes saves when StatsHub shows no
  // position ("—", "N/A") are not positions: drop them so the page
  // shows no position line instead of an English/dash stub.
  if (trimmed === "—" || trimmed === "-" || /^n\/?a$/i.test(trimmed)) return null;
  const key = trimmed.toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").replace(/\.$/, "");
  return POSITION_PT[key] ?? translatePositionFallback(trimmed, key) ?? position;
}

// Match notes read in Portuguese because the collection prompt orders
// the `note` field written in Portuguese in the first place
// ("OBSERVAÇÃO DO JOGO (campo note) SEMPRE EM PORTUGUÊS" in
// startMatchesPull); the saved note is shown as written.

type TeamLinesInput = MatchInput["home"];
type PlayerLineInput = TeamLinesInput["shots"][number];

// Formation role normalization (2026-12-13): the role arrives in
// Portuguese with the fixed vocabulary; anything empty or a
// placeholder ("—", "N/A") is unknown and becomes null, so the
// depth layer never acts on a guessed role.
function normalizeFormationRole(
  role: string | null | undefined,
): string | null {
  if (!role) return null;
  const trimmed = role.trim();
  if (trimmed === "" || trimmed === "—" || trimmed === "-" || /^n\/?a$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function normalizePlayerLine(p: PlayerLineInput): PlayerLineInput {
  // normalizePosition's result is used verbatim: it already passes
  // null/undefined and Portuguese values through, and its explicit
  // null for placeholders ("—", "N/A") must NOT fall back to the raw
  // value (a `?? p.position` here used to resurrect the "—").
  return {
    ...p,
    position: normalizePosition(p.position),
    // Formation role (2026-12-13): collected in Portuguese with the
    // fixed vocabulary of FORMATION_RULE_PT; only trimmed here, and
    // an empty/placeholder value becomes null (unknown, never a
    // guessed role).
    formationRole: normalizeFormationRole(p.formationRole),
    substitute: p.substitute
      ? {
          ...p.substitute,
          position: normalizePosition(p.substitute.position),
          formationRole: normalizeFormationRole(p.substitute.formationRole),
        }
      : p.substitute,
  };
}

export function normalizeTeamLines(t: TeamLinesInput): TeamLinesInput {
  return {
    shots: t.shots.map(normalizePlayerLine),
    // Rows saved before shots on target existed (and leagues that
    // never collect it) have no such list; normalize to empty.
    shotsOnTarget: (t.shotsOnTarget ?? []).map(normalizePlayerLine),
    shotsOutsideBox: t.shotsOutsideBox.map(normalizePlayerLine),
    tackles: t.tackles.map(normalizePlayerLine),
    foulsCommitted: t.foulsCommitted.map(normalizePlayerLine),
    foulsSuffered: t.foulsSuffered.map(normalizePlayerLine),
    // Rows saved before the dispossessed collection existed have no
    // such list; normalize to an empty list so the client always sees
    // the field.
    dispossessed: (t.dispossessed ?? []).map(normalizePlayerLine),
    // Rows saved before the dominance context existed have none;
    // normalize to null so the client always sees the field. A context
    // saved before the team foul averages existed gets them as null,
    // so the client never has to guess whether the field is missing
    // or simply not collected yet.
    context: t.context
      ? {
          possessionPct: t.context.possessionPct ?? null,
          shotsForPerGame: t.context.shotsForPerGame ?? null,
          shotsAgainstPerGame: t.context.shotsAgainstPerGame ?? null,
          foulsCommittedPerGame: t.context.foulsCommittedPerGame ?? null,
          foulsSufferedPerGame: t.context.foulsSufferedPerGame ?? null,
        }
      : null,
    // Rows saved before the formation collection existed have none;
    // normalize to null so the client always sees the field and the
    // depth layer simply does not act on those matches.
    formation: t.formation ?? null,
  };
}

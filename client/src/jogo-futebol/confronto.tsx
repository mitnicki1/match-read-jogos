import { fmt1 } from "../algorithms/core";
import { type Confronto, type Dominance } from "../algorithms/football";
import { SequenceView } from "../compartilhados/sequencia-e-selos";
import { FOCUS_RING } from "../utilidades/texto-e-datas";
import { useState } from "react";

// The "Confronto direto" block under the Desarmes table (user request,
// 2026-12-12): the clear same-side pairs for the team on screen — who
// tackles, who he faces position-against-position, how often that
// opponent is dispossessed ("desarmado") compared with the tackler's
// own tackle average, and the adjusted expectation. Rendered only
// when at least one pair clears the bar (see tackleConfronto, which
// requires the real dispossessed data); switching the team tab flips
// the crossing.
export function ConfrontoDireto({
  confronto,
  teamName,
  opponentName,
}: {
  confronto: Confronto;
  teamName: string;
  opponentName: string;
}) {
  const { pairs, reference } = confronto;
  return (
    <section
      aria-label="Confronto direto de desarmes"
      className="mt-2 border-t border-[var(--border)] pt-2.5 pb-1"
    >
      <div>
        <h3 className="text-[13.5px] font-semibold">Confronto direto</h3>
        <p className="pt-0.5 text-[11px] leading-snug break-words text-[var(--dim)]">
          Quem desarma no <strong className="font-medium text-[var(--text)]">{teamName}</strong>{" "}
          contra quem ele enfrenta no mesmo lado do campo e mais é desarmado no{" "}
          <strong className="font-medium text-[var(--text)]">{opponentName}</strong>.
        </p>
        <ul className="mt-2 space-y-2">
          {pairs.map(({ tackler, target, boostPct, expected }) => (
            <li
              key={`${tackler.name}|${target.name}`}
              className="rounded-[3px] border border-[var(--border)] bg-[var(--surface-alt)] px-2.5 py-2"
            >
              <div className="grid gap-1 sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-2.5">
                <div className="min-w-0">
                  <p className="text-[12.5px] leading-tight font-medium break-words">
                    {tackler.name}
                    {tackler.position && (
                      <span className="font-normal text-[var(--faint)]">
                        {" "}
                        · {tackler.position}
                      </span>
                    )}
                  </p>
                  <p className="pt-0.5 text-[11px] leading-snug break-words text-[var(--dim)]">
                    desarma{" "}
                    <span className="font-medium text-[var(--text)]">
                      {fmt1(tackler.average)} por jogo
                    </span>
                  </p>
                  <p className="pt-0.5">
                    <SequenceView sequence={tackler.sequence} playerName={tackler.name} />
                  </p>
                </div>
                <p
                  className="text-[11px] text-[var(--faint)] sm:text-center"
                  aria-hidden="true"
                >
                  contra
                </p>
                <div className="min-w-0 sm:text-right">
                  <p className="text-[12.5px] leading-tight font-medium break-words">
                    {target.name}
                    {target.position && (
                      <span className="font-normal text-[var(--faint)]">
                        {" "}
                        · {target.position}
                      </span>
                    )}
                  </p>
                  <p className="pt-0.5 text-[11px] leading-snug break-words text-[var(--dim)]">
                    é desarmado{" "}
                    <span className="font-medium text-[var(--text)]">
                      {fmt1(target.average)}× por jogo
                    </span>
                    {target.touchesAverage !== null && (
                      <> · {Math.round(target.touchesAverage)} toques/jogo</>
                    )}
                  </p>
                  <p className="pt-0.5">
                    <SequenceView sequence={target.sequence} playerName={target.name} />
                  </p>
                </div>
              </div>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[11.5px] leading-snug">
                <span className="text-[var(--dim)]">
                  Expectativa ajustada de {tackler.name}:
                </span>
                <span className="font-[family-name:var(--font-condensed)] text-[12px] font-medium text-[var(--green-text)]">
                  {fmt1(expected)} desarmes
                </span>
                <span className="text-[11px] text-[var(--dim)]">
                  (+{boostPct}% sobre a média de {fmt1(tackler.average)})
                </span>
              </p>
            </li>
          ))}
        </ul>
        <p className="pt-2 text-[11px] leading-snug break-words text-[var(--faint)]">
          Como sai o ajuste: quanto o alvo é desarmado acima da referência deste jogo (
          {fmt1(reference)}×/jogo, média dos que mais são desarmados nos dois times),
          limitado a +30%.
        </p>
      </div>
    </section>
  );
}

// The "Domínio do confronto" block at the top of the match page (user
// request, 2026-12-12; verdict-first layout in the intuitive-design
// pass the same day, after the user asked what the adjustment
// percentage meant): the conclusion first — who tends to dominate —
// then the strength bar, then the numbers behind it (average
// possession, shots per game, shots conceded per game, each team's
// averages in this competition, the stronger side of each row in
// field green). The AdjustmentBanner above the table explains what this
// dominance does to each market's expectation. The teams' fouls
// committed/suffered per game joined the numbers later the same day
// (the reds lesson: check whether the teams actually foul before
// trusting a fouls market) — no green there, since more fouls is not
// "stronger"; a value under 10 per game, the context filter's bar,
// reads in orange instead. A row only appears when both teams have
// the number; nothing is invented to fill it.
export function DominioConfronto({
  dominance,
  homeName,
  awayName,
  cupSample = false,
  hideFoulRows = false,
}: {
  dominance: Dominance;
  homeName: string;
  awayName: string;
  // Cup match (2026-12-13 adaptation): the context numbers are each
  // team's league averages, so the footnote says so instead of
  // claiming this championship's numbers.
  cupSample?: boolean;
  // Super League Grécia (2026-12-18): no fouls market there, so the
  // teams' fouls-per-game rows do not show either — the stored
  // numbers stay saved, hidden, like the player fouls lists. Every
  // other championship keeps the rows exactly as before.
  hideFoulRows?: boolean;
}) {
  const { homeShare, home, away } = dominance;
  // Null share = the source published only the foul averages: the
  // block then shows just the numbers, with no verdict and no bar.
  const homePct = homeShare !== null ? Math.round(homeShare * 100) : null;
  const awayPct = homePct !== null ? 100 - homePct : null;
  const balanced = homeShare !== null && Math.abs(homeShare - 0.5) < 0.03;
  const dominantName =
    homeShare !== null && homeShare >= 0.5 ? homeName : awayName;
  const dominatedName =
    homeShare !== null && homeShare >= 0.5 ? awayName : homeName;
  // Each row carries its own value classes: the stronger side of a
  // dominance row (more possession/shots; fewer shots conceded) in
  // field green, the other in dim; on the foul rows, a value under
  // 10 per game — the context filter's bar — in orange.
  const rows: {
    label: string;
    homeValue: string;
    awayValue: string;
    homeClass: string;
    awayClass: string;
  }[] = [];
  const stronger = (
    homeBetter: boolean | null,
  ): { homeClass: string; awayClass: string } => ({
    homeClass:
      homeBetter === true ? "text-[var(--green-text)]" : "text-[var(--dim)]",
    awayClass:
      homeBetter === false ? "text-[var(--green-text)]" : "text-[var(--dim)]",
  });
  const foulClass = (value: number): string =>
    value < 10 ? "text-[var(--orange-text)]" : "text-[var(--dim)]";
  if (home.possessionPct != null && away.possessionPct != null) {
    rows.push({
      label: "Posse média",
      homeValue: `${fmt1(home.possessionPct)}%`,
      awayValue: `${fmt1(away.possessionPct)}%`,
      ...stronger(
        home.possessionPct === away.possessionPct
          ? null
          : home.possessionPct > away.possessionPct,
      ),
    });
  }
  if (home.shotsForPerGame != null && away.shotsForPerGame != null) {
    rows.push({
      label: "Chutes por jogo",
      homeValue: fmt1(home.shotsForPerGame),
      awayValue: fmt1(away.shotsForPerGame),
      ...stronger(
        home.shotsForPerGame === away.shotsForPerGame
          ? null
          : home.shotsForPerGame > away.shotsForPerGame,
      ),
    });
  }
  if (home.shotsAgainstPerGame != null && away.shotsAgainstPerGame != null) {
    rows.push({
      label: "Chutes cedidos por jogo",
      homeValue: fmt1(home.shotsAgainstPerGame),
      awayValue: fmt1(away.shotsAgainstPerGame),
      ...stronger(
        home.shotsAgainstPerGame === away.shotsAgainstPerGame
          ? null
          : home.shotsAgainstPerGame < away.shotsAgainstPerGame,
      ),
    });
  }
  if (!hideFoulRows && home.foulsCommittedPerGame != null && away.foulsCommittedPerGame != null) {
    rows.push({
      label: "Faltas cometidas/jogo",
      homeValue: fmt1(home.foulsCommittedPerGame),
      awayValue: fmt1(away.foulsCommittedPerGame),
      homeClass: foulClass(home.foulsCommittedPerGame),
      awayClass: foulClass(away.foulsCommittedPerGame),
    });
  }
  if (!hideFoulRows && home.foulsSufferedPerGame != null && away.foulsSufferedPerGame != null) {
    rows.push({
      label: "Faltas sofridas/jogo",
      homeValue: fmt1(home.foulsSufferedPerGame),
      awayValue: fmt1(away.foulsSufferedPerGame),
      homeClass: foulClass(home.foulsSufferedPerGame),
      awayClass: foulClass(away.foulsSufferedPerGame),
    });
  }
  const hasFoulRows = rows.some((r) => r.label.startsWith("Faltas"));
  const [showMetrics, setShowMetrics] = useState(false);
  return (
    <section aria-label="Domínio do confronto" className="pt-3">
      {homeShare !== null && homePct !== null && awayPct !== null && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[11px] text-[var(--dim)]">
            <span>Domínio do confronto</span>
            <span className="min-w-0 text-right font-medium break-words text-[var(--text)]">
              {balanced ? "Equilibrado" : `${dominantName} domina`}
            </span>
          </div>
          <div
            className="mt-[5px] flex h-[3px] bg-[var(--border-soft)]"
            role="img"
            aria-label={`Índice de domínio: ${homeName} ${homePct}%, ${awayName} ${awayPct}%`}
          >
            <div className="bg-[var(--accent)]" style={{ width: `${homePct}%` }} />
            <div className="bg-[var(--bar-b)]" style={{ width: `${awayPct}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 pt-[4px] font-[family-name:var(--font-condensed)] text-[10.5px] text-[var(--faint)]">
            <span>
              {home.possessionPct != null && <>posse {fmt1(home.possessionPct)}%</>}
              {home.possessionPct != null && home.shotsForPerGame != null && " · "}
              {home.shotsForPerGame != null && (
                <>chutes {fmt1(home.shotsForPerGame)}</>
              )}
            </span>
            <span>
              {away.possessionPct != null && <>posse {fmt1(away.possessionPct)}%</>}
              {away.possessionPct != null && away.shotsForPerGame != null && " · "}
              {away.shotsForPerGame != null && (
                <>chutes {fmt1(away.shotsForPerGame)}</>
              )}
            </span>
          </div>
          <p className="pt-1 text-[12px] leading-snug break-words text-[var(--dim)]">
            {balanced ? (
              <>
                Jogo equilibrado: nenhum dos dois domina a posse, e o ajuste pelo
                confronto fica perto de zero.
              </>
            ) : (
              <>
                <strong className="font-medium text-[var(--text)]">
                  {dominantName}
                </strong>{" "}
                domina a posse e cria mais;{" "}
                <strong className="font-medium text-[var(--text)]">
                  {dominatedName}
                </strong>{" "}
                defende mais baixo e cede chutes.
              </>
            )}
          </p>
        </>
      )}
      {rows.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showMetrics}
            onClick={() => setShowMetrics((v) => !v)}
            className={`mt-1 flex min-h-8 items-center gap-1.5 rounded-[3px] border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--text)] ${FOCUS_RING}`}
          >
            <span aria-hidden="true">{showMetrics ? "−" : "+"}</span> Métricas do
            domínio
          </button>
          {showMetrics && (
            <div className="mt-1.5 border-t border-[var(--border-soft)] pt-1 pb-0.5">
              <dl>
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center gap-2 py-[3px] text-[12px]"
                  >
                    <dd
                      className={`font-[family-name:var(--font-condensed)] text-[12.5px] font-medium ${row.homeClass}`}
                    >
                      {row.homeValue}
                    </dd>
                    <dt className="text-center text-[11px] leading-tight break-words text-[var(--dim)]">
                      {row.label}
                    </dt>
                    <dd
                      className={`text-right font-[family-name:var(--font-condensed)] text-[12.5px] font-medium ${row.awayClass}`}
                    >
                      {row.awayValue}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="pt-1 text-[11px] leading-snug break-words text-[var(--faint)]">
                {homeShare !== null && (
                  <>
                    Índice pela posse média e pelos chutes a favor/cedidos dos dois
                    times {cupSample ? "nas ligas deles" : "neste campeonato"}. O
                    ajuste na expectativa de cada jogador é limitado a ±30%.{" "}
                  </>
                )}
                {hasFoulRows && (
                  <>
                    Faltas são médias dos times{" "}
                    {cupSample ? "nas ligas deles" : "neste campeonato"}; abaixo de 10
                    por jogo, o número fica em laranja — pouco contato para o mercado
                    de faltas.
                  </>
                )}
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

import { nameKey } from "../../../server/src/shared";
import { fmt1 } from "../algorithms/core";
import { type ApprovedPlayer, CUP_LEAGUES, type Confronto, type Match, type StatKey, approvedInMarket, contextAdjustmentPct, footballApprovalArgs, footballMatchContext, isGreekLeague, visibleStats } from "../algorithms/football";
import { type TicketControls, type TicketPick, makeTicketPick, ticketPickId } from "../bilhete/bilhete";
import { TicketButton, TicketOpenButton } from "../bilhete/botoes";
import { AvgSeq, BancoTag, DestaqueTag, PlayerRow, RegularSeal } from "../compartilhados/sequencia-e-selos";
import { type Theme, ThemeToggle } from "../compartilhados/tema-e-esporte";
import { ConfrontoDireto, DominioConfronto } from "../jogo-futebol/confronto";
import { FOCUS_RING, dayStripLabel, displayTeamName, kickoffLabel, leagueCountry, leagueLabel } from "../utilidades/texto-e-datas";
import { ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function MatchDetail({
  match,
  statKey,
  onStatChange,
  onBack,
  ticketIds,
  onToggleTicket,
  ticketCount,
  ticketAlerts,
  onOpenTicket,
  theme,
  onThemeChange,
}: {
  match: Match;
  statKey: StatKey;
  onStatChange: (key: StatKey) => void;
  onBack: () => void;
  // Bilhete do usuário (2026-12-17): ids já selecionados e o
  // alternar de uma perna montada aqui, no mercado aberto.
  ticketIds: Set<string>;
  onToggleTicket: (pick: TicketPick) => void;
  // Botão Bilhete no topo da página (2026-12-18): o painel só
  // abre pelo clique; contagem e alerta vêm da seleção salva.
  ticketCount: number;
  ticketAlerts: number;
  onOpenTicket: () => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}) {
  // The user picks which team to see (user requests, 2026-12-17:
  // "deixe o usuário escolher o time, não é pra mostrar os dois já
  // abertos", then "não precisa selecionar o time que quer ver as
  // médias, já abre predefinido no time A"): every match opens on
  // the home team (time A — MatchDetail is keyed by match id in App,
  // so the choice never carries over from the previous match), and
  // the Casa/Visitante buttons switch to the other side — only the
  // chosen team's table is on screen. The statistic is NOT reset
  // here: it is remembered across matches (state lives in App).
  const [selectedTeam, setSelectedTeam] = useState<"home" | "away">("home");
  const [showNote, setShowNote] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    setSelectedTeam("home");
    setShowNote(false);
  }, [match.id]);

  const teams: { key: "home" | "away"; name: string }[] = [
    { key: "home", name: displayTeamName(match.homeTeam) },
    { key: "away", name: displayTeamName(match.awayTeam) },
  ];
  const stats = visibleStats(match.league);
  // If the remembered statistic is hidden in this league (e.g. tackles
  // in a shots-only league match), fall back to shots for display only —
  // the remembered choice itself is kept for the next match.
  const activeStat: StatKey = stats.some((s) => s.key === statKey) ? statKey : "shots";
  const activeLabel = stats.find((s) => s.key === activeStat)?.label ?? "Chutes";
  // Confronto direto (user request, 2026-12-12): inside Desarmes,
  // each team against the opponent on the same side of the pitch;
  // the clear pairs render in the block under the table, and the
  // boost of each pair also feeds the value highlight and the
  // silent ordering in Desarmes (2026-12-12 value rules — the
  // Gruber case). Both teams are crossed once per match so the
  // counts below judge each team with its own crossing.
  // Every clear matchup's boost (2026-12-13): a tackler facing a
  // target who cedes far above the reference carries that push in
  // his value score — and therefore in the Melhores ordering that
  // defines the five shown (2026-12-18) — even when that target
  // is already paired with another tackler in the block.
  // Domínio do confronto (user request, 2026-12-12): the dominance
  // block at the top of the match page (including each team's fouls
  // committed/suffered per game) and the per-player context
  // adjustment for each team in the selected market. Both disappear when the
  // match has no team context stored yet.
  // Filtro de contexto v1 (2026-12-12): the raw adjustment (null only
  // when the match has no dominance data) feeds the context check
  // that gates the Regular seal in each row and the value
  // highlight's balanced-or-against window.
  // Team foul averages for the context filter (2026-12-12): each
  // team and its opponent, straight from each context — they
  // apply even when the match has no dominance share, and stay null
  // (no bar) until the averages are collected.
  // A montagem desse contexto (domínio + confronto + boosts +
  // faltas + árbitro + formação) é a mesma das Melhores, numa
  // fonte só: footballMatchContext/footballApprovalArgs em
  // algorithms/football.ts (deduplicação clean code, 2026-12-21).
  const matchContext = useMemo(() => footballMatchContext(match), [match]);
  const { dominance, confrontoByTeam } = matchContext;
  // Só quem passa na regra (2026-12-12): the market list is the
  // 5 best approved players by the Melhores system (2026-12-18),
  // ordered silently by that same criterion.
  // The Confronto direto block follows the same rule — a pair only
  // shows when its tackler is approved in Desarmes (the favourable
  // pair still counts inside the context filter itself, as in v1,
  // before this display cut).
  const approvalFor = (t: "home" | "away") =>
    approvedInMarket(
      footballApprovalArgs(match, matchContext, t, activeStat),
    );
  // Counts per market for the chosen team only (the one on screen),
  // shown on the chips so an empty market is known before tapping
  // it — with the entry rule many single markets are legitimately
  // empty, and the count points to where the players are. Entry
  // depends on situação, function and zeros, so these counts are
  // exact whatever the context data; the team is judged with its
  // own context, foul rates and crossing.
  const countIn = (t: "home" | "away", key: StatKey): number =>
    approvedInMarket(footballApprovalArgs(match, matchContext, t, key))
      .approved.length;
  const statCounts = new Map(
    stats.map((s) => [s.key, countIn(selectedTeam, s.key)]),
  );
  // One view per team for the selected market: its approved players,
  // its context adjustment and (in Desarmes) its Confronto direto
  // block, cut to tacklers approved in the market.
  const teamViews = teams.map((t) => {
    const approval = approvalFor(t.key);
    const approvedNames = new Set(
      approval.approved.map((pl) => nameKey(pl.name)),
    );
    const confronto = activeStat === "tackles" ? confrontoByTeam[t.key] : null;
    const confrontoShown: Confronto | null = confronto
      ? {
          reference: confronto.reference,
          pairs: confronto.pairs.filter((pair) =>
            approvedNames.has(nameKey(pair.tackler.name)),
          ),
        }
      : null;
    return {
      ...t,
      approval,
      adjustmentPct: contextAdjustmentPct(dominance, t.key, activeStat),
      confrontoShown,
      opponentName: teams.find((o) => o.key !== t.key)?.name ?? "",
    };
  });
  // The match note is only worth a section when it tells the user
  // something about THIS match (absences, doubts). Pure process text —
  // how the data was pulled, which site was blocked, filter bookkeeping —
  // is not useful on screen and is dropped entirely (user follow-up,
  // 2026-12-10: keep only texts that are necessary and useful). Sentences
  // that merely repeat what the top of the match page already says —
  // that the numbers are averages/sequences from the last games in this
  // competition, most recent first — are dropped for the same reason
  // (user request, 2026-12-10): Observações keeps only new, useful
  // information about the match itself.
  const usefulNote = useMemo(() => {
    if (!match.note) return null;
    const processOnly =
      /(statsHub|fotmob|sofascore|cloudflare|bloquead|carreg|publica|tabela|filtro|amostra de 1 jogo|exclu[ií]d|m[ée]dias?|sequ[êe]ncia|mais recente primeiro|[úu]ltimos (jogos|\d+ jogos)|jogos (neste|no|do) campeonato|neste campeonato)/i;
    const sentences = match.note
      .split(/(?<=[.!])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !processOnly.test(s));
    const joined = sentences.join(" ").trim();
    return joined.length > 0 ? joined : null;
  }, [match.note]);

  const country = leagueCountry(match.league);
  const whenLabel = `${dayStripLabel(match.date)} · ${kickoffLabel(match.kickoff)}`;

  return (
    <div>
      <div className="flex items-center gap-2 border-b border-[var(--border)] pt-0.5 pb-2.5">
        <button
          type="button"
          onClick={onBack}
          className={`shrink-0 pr-1 text-[13px] text-[var(--dim)] ${FOCUS_RING}`}
        >
          <span aria-hidden="true">‹</span> Jogos
        </button>
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--dim)]">
          {leagueLabel(match.league)}
          {country ? ` · ${country}` : ""}
        </span>
        <ThemeToggle theme={theme} onThemeChange={onThemeChange} />
        <TicketOpenButton
          count={ticketCount}
          alerts={ticketAlerts}
          onOpen={onOpenTicket}
        />
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-3 pb-0.5">
        <h2 className="min-w-0 text-[15.5px] leading-[1.2] font-semibold tracking-[-0.01em] break-words min-[431px]:text-[17px]">
          {teams[0]?.name} <span className="font-normal text-[var(--dim)]">×</span>{" "}
          {teams[1]?.name}
        </h2>
        <span className="shrink-0 text-[12.5px] whitespace-nowrap text-[var(--dim)]">
          {whenLabel}
        </span>
      </div>

      {dominance ? (
        <DominioConfronto
          cupSample={CUP_LEAGUES.has(match.league)}
          hideFoulRows={isGreekLeague(match.league)}
          dominance={dominance}
          homeName={teams[0]?.name ?? ""}
          awayName={teams[1]?.name ?? ""}
        />
      ) : (
        <p className="pt-1.5 text-[12px] leading-snug text-[var(--dim)]">
          Domínio do confronto ainda não calculado para este jogo — vale a média
          normal de cada jogador, sem ajuste.
        </p>
      )}
      {match.referee && (
        <p className="pt-1.5 text-[11.5px] leading-snug break-words text-[var(--dim)]">
          Árbitro: {match.referee.name}
          {match.referee.yellowPerGame != null && (
            <>
              {" · "}
              <span className="font-[family-name:var(--font-condensed)] text-[12.5px] text-[var(--text)]">
                {fmt1(match.referee.yellowPerGame)}
              </span>{" "}
              amarelos por jogo
            </>
          )}
          {match.referee.redPerGame != null &&
            ` · ${fmt1(match.referee.redPerGame)} vermelhos/jogo`}
          {match.referee.penaltiesPerGame != null &&
            ` · ${fmt1(match.referee.penaltiesPerGame)} pênaltis/jogo`}
        </p>
      )}

      {/* Escolha de time — abre predefinido no time A (Casa), como no
          protótipo; só o time escolhido aparece abaixo. */}
      <div className="mt-3 flex gap-1.5" role="group" aria-label="Time">
        {teams.map((t) => {
          const active = t.key === selectedTeam;
          const side = t.key === "home" ? "Casa" : "Visitante";
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={active}
              aria-label={`Ver ${t.name}, ${side.toLowerCase()}`}
              onClick={() => setSelectedTeam(t.key)}
              className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[3px] border px-2.5 py-1.5 text-left text-[12.5px] font-medium ${FOCUS_RING} ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border)]"
              }`}
            >
              <span className="min-w-0 break-words whitespace-normal">{t.name}</span>
              <small className="shrink-0 text-[11px] font-normal text-[var(--dim)]">
                {side}
              </small>
            </button>
          );
        })}
      </div>

      {/* Mercados em uma linha, nomes curtos do protótipo (Chutes,
          Fora, Desarmes, Cometidas, Sofridas); o título abaixo mostra
          o nome inteiro do mercado aberto. */}
      <div className="mt-3.5 flex gap-[5px]" role="group" aria-label="Mercado">
        {stats.map(({ key, label, short }) => {
          const active = key === activeStat;
          const count = statCounts.get(key) ?? 0;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              aria-label={`${label}, ${count} ${count === 1 ? "jogador" : "jogadores"} na regra`}
              onClick={() => onStatChange(key)}
              className={`min-h-[34px] min-w-0 flex-1 rounded-[3px] border px-0.5 py-1.5 text-[11.5px] min-[431px]:text-[12.5px] ${FOCUS_RING} ${
                active
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
                  : "border-[var(--border)] text-[var(--dim)]"
              }`}
            >
              {short}
            </button>
          );
        })}
      </div>

      <p className="sr-only">
        Sequência do jogo mais recente para o mais antigo. Toque na sequência
        para copiar.
      </p>

      {teamViews
        .filter((view) => view.key === selectedTeam)
        .map((view) => (
        <section key={view.key} aria-label={`${view.name} · ${activeLabel}`}>
          <div className="mt-3.5 flex flex-wrap items-baseline justify-between gap-x-2.5 gap-y-0.5">
            <h3 className="text-[13.5px] font-semibold whitespace-nowrap">{activeLabel}</h3>
            <span className="text-[11.5px] whitespace-nowrap text-[var(--dim)]">
              {CUP_LEAGUES.has(match.league)
                ? "Últimos jogos na liga do time"
                : "Últimos jogos no campeonato"}
            </span>
          </div>

          <AdjustmentBanner
            pct={view.adjustmentPct}
            teamName={view.name}
            statLabel={activeLabel}
          />

          <section aria-label={`${view.name} · ${activeLabel}`}>
            <TeamStatTable
              approved={view.approval.approved}
              hiddenUnavailable={view.approval.hiddenUnavailable}
              ticket={{
              statLabel: activeLabel,
              isSelected: (playerName) =>
                ticketIds.has(
                  ticketPickId(match, view.key, playerName, activeStat),
                ),
              toggle: (player) =>
                onToggleTicket(
                  makeTicketPick(
                    match,
                    view.key,
                    view.name,
                    activeStat,
                    activeLabel,
                    player,
                  ),
                ),
              }}
            />
          </section>

          {view.confrontoShown && view.confrontoShown.pairs.length > 0 && (
            <ConfrontoDireto
              confronto={view.confrontoShown}
              teamName={view.name}
              opponentName={view.opponentName}
            />
          )}
        </section>
      ))}

      {/* A useful match note (absences, doubts) lives in a collapsed
          "Observações" section below the table, one tap away — never as
          a paragraph under the title. When the stored note is only
          process text, the section does not exist at all. */}
      {usefulNote && (
        <div className="pt-2.5">
          <button
            type="button"
            aria-expanded={showNote}
            onClick={() => setShowNote((v) => !v)}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-[3px] border border-[var(--border)] px-2.5 text-[12.5px] text-[var(--dim)] ${FOCUS_RING}`}
          >
            Observações
            <ChevronDown
              className={`h-3.5 w-3.5 text-[var(--dim)] transition-transform ${showNote ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          {showNote && (
            <p className="pt-1.5 text-[12px] leading-snug break-words text-[var(--dim)]">{usefulNote}</p>
          )}
        </div>
      )}
      <p className="mt-3.5 text-[11.5px] text-[var(--dim)]">
        Sequência só de jogos como titular, do mais recente para o mais antigo.
      </p>
    </div>
  );
}

// The adjustment in one compact line (prototype layout, 2026-12-12):
// the percentage is how much this match's dominance raises or lowers
// each player's expectation in this market versus his normal average.
// No reading guide: the entry rule behind the list is internal and
// not explained in the interface (user request, 2026-12-12).
export function AdjustmentBanner({
  pct,
  teamName,
  statLabel,
}: {
  pct: number | null;
  teamName: string;
  statLabel: string;
}) {
  const positive = pct !== null && pct > 0;
  const Icon = positive ? TrendingUp : TrendingDown;
  return (
    <div className="pt-1">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-snug text-[var(--dim)]">
        {pct !== null && (
          <Icon
            strokeWidth={1.4}
            className={`h-3.5 w-3.5 shrink-0 ${positive ? "text-[var(--green-text)]" : "text-[var(--dim)]"}`}
            aria-hidden="true"
          />
        )}
        {pct === null ? (
          <>
            <span className="font-medium text-[var(--text)]">Sem ajuste relevante</span>{" "}
            para o {teamName} em {statLabel.toLowerCase()}
          </>
        ) : (
          <>
            Expectativa{" "}
            <span
              className={`font-[family-name:var(--font-condensed)] text-[13px] font-medium ${positive ? "text-[var(--green-text)]" : "text-[var(--text)]"}`}
            >
              {positive ? `+${pct}%` : `${pct}%`}
            </span>{" "}
            neste mercado · {teamName}
          </>
        )}
      </p>
    </div>
  );
}

// Only who passes the entry rule (user decision, 2026-12-12): the
// table lists the approved players in silent value order
// (valueScoreFor), delivered (average) order breaking ties. When nobody passes, one short empty
// state says so — the market does not fill with near-misses. A
// lesionado/suspenso starter heads his probable substitute's row
// when that substitute passed (arrow between them, 2026-12-17); a
// discreet note under the table counts the unavailable starters
// whose substitute did not pass and who stay hidden.
export function TeamStatTable({
  approved,
  hiddenUnavailable,
  ticket,
}: {
  approved: ApprovedPlayer[];
  hiddenUnavailable: number;
  ticket: TicketControls;
}) {
  // Indisponíveis no topo, como no protótipo: cada lesionado/suspenso
  // com a seta para o provável substituto e as médias dele logo
  // abaixo. Quem já aparece como substituto ali não se repete na
  // tabela principal.
  const unavailablePairs = approved.flatMap((player) =>
    player.unavailableStarters.map((starter) => ({ starter, player })),
  );
  const mainRows = approved.filter((pl) => pl.unavailableStarters.length === 0);
  return (
    <div>
      {unavailablePairs.length > 0 && (
        <div>
          <p className="mt-3.5 text-[11px] font-semibold whitespace-nowrap text-[var(--red-text)]">
            Indisponíveis neste jogo
          </p>
          <div className="mt-2 space-y-2">
          {unavailablePairs.map(({ starter, player }) => (
            <div
              key={`${starter.name}-${player.name}`}
              className="rounded-[3px] border border-[var(--border)] bg-[var(--surface-alt)] px-2.5 py-2"
            >
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span className="text-[13px] leading-tight font-semibold break-words whitespace-normal text-[var(--dim)]">
                  {starter.name}
                </span>
                {starter.position && (
                  <span className="text-[11px] whitespace-nowrap text-[var(--dim)]">
                    {starter.position}
                  </span>
                )}
                <span className="rounded-[2px] border border-[var(--red)] px-1.5 py-[2.5px] text-[10px] leading-none whitespace-nowrap text-[var(--red-text)]">
                  {starter.reason === "lesionado"
                    ? "Lesionado"
                    : starter.reason === "suspenso"
                      ? "Suspenso"
                      : "Indisponível"}
                </span>
              </div>
              <div className="mt-2 ml-3 border-l border-[var(--border)] pl-2.5">
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] text-[var(--dim)]">
                  <span>
                    <span aria-hidden="true">↳</span> Provável substituto:{" "}
                    <strong className="font-semibold text-[var(--text)]">
                      {player.name}
                    </strong>
                    {player.position && <> · {player.position}</>}
                  </span>
                  {player.regular && <RegularSeal regular={player.regular} />}
                  {player.highlighted && <DestaqueTag />}
                  {player.bench ? (
                    <BancoTag />
                  ) : player.doubt ? (
                    <span className="rounded-[2px] border border-[var(--red)] px-1.5 py-[2.5px] text-[10px] leading-none whitespace-nowrap text-[var(--red-text)]">
                      Dúvida
                    </span>
                  ) : null}
                  {/* Linha visível só pela exceção do banco com
                      mais de 3 zeros (2026-12-18) não oferece
                      "+ Bilhete"; quem já estava selecionado
                      mantém o botão para tirar, sem apagar a
                      seleção salva. */}
                  {(!player.benchZerosException ||
                    ticket.isSelected(player.name)) && (
                    <span className="ml-auto">
                      <TicketButton
                        selected={ticket.isSelected(player.name)}
                        playerName={player.name}
                        statLabel={ticket.statLabel}
                        onToggle={() => ticket.toggle(player)}
                      />
                    </span>
                  )}
                </span>
                <AvgSeq
                  average={player.average}
                  sequence={player.sequence}
                  playerName={player.name}
                />
              </div>
            </div>
          ))}
          </div>
        </div>
      )}
      {/* Cada jogador em um card, com espaçamento entre eles e
          tipografia menor e compacta (pedido do usuário, 2026-12-17). */}
      <div className="flex justify-between gap-2.5 border-b border-[var(--border)] pt-2 pb-1.5 text-[10.5px] font-medium whitespace-nowrap text-[var(--dim)]">
        <span>Jogador</span>
        <span>Média · últimos 10</span>
      </div>
      <ul className="mt-2 space-y-2">
        {mainRows.map((pl, i) => (
          <PlayerRow key={`${pl.name}-${i}`} player={pl} ticket={ticket} />
        ))}
      </ul>
      {approved.length === 0 && (
        <p className="pt-2 pb-1 text-[12px] text-[var(--dim)]">
          Nenhum jogador passou na regra neste mercado
        </p>
      )}
      {hiddenUnavailable > 0 && (
        <p className="flex flex-wrap items-baseline gap-1.5 pt-2 text-[11px] leading-snug text-[var(--dim)]">
          <span
            className="inline-block h-1.5 w-1.5 shrink-0 translate-y-[-1px] rounded-[2px] bg-[var(--red)]"
            aria-hidden="true"
          />
          {hiddenUnavailable}{" "}
          {hiddenUnavailable === 1
            ? "indisponível ocultado neste mercado."
            : "indisponíveis ocultados neste mercado."}
        </p>
      )}
    </div>
  );
}

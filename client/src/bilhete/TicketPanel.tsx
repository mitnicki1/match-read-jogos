import { fmt1 } from "../algorithms/core";
import { type Match } from "../algorithms/football";
import { type NbaMatch } from "../algorithms/nba";
import { type TicketPick, resolveTicketPick, ticketSideLabel } from "../bilhete/bilhete";
import { COPIED_EVENT, copyText } from "../compartilhados/sequencia-e-selos";
import { FOCUS_RING, type Sport, dateLabel, displayTeamName, kickoffLabel, leagueLabel } from "../utilidades/texto-e-datas";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

// Painel do bilhete (user request, 2026-12-17; acesso só pelo
// botão Bilhete no topo desde 2026-12-18, sem barra fixa embaixo
// à mostra): como um bilhete de aposta — aberto pelo clique,
// mostra os jogadores: jogador, time, jogo, mercado, linha
// (ajustável de 0,5 em 0,5) e x/10 na linha, com remover
// individual, limpar, copiar e Fechar (também fecha tocando
// fora ou com Esc, voltando para onde estava). A seleção é do
// usuário e fica salva no aparelho; nada entra ou sai sozinho.
//
// Futebol e NBA separados (user request, 2026-12-21:
// "diferenciar o que é selecionado de futebol para o que é de
// NBA"; em abas por ordem dele em 2026-12-22, "Pode ser em
// abas?"): abas Futebol e NBA, uma de cada vez, cada uma com
// sua contagem na aba, suas pernas na ordem em que entraram
// (numeração própria, recomeçando em 1) e seu Copiar/Limpar —
// copiar ou limpar um esporte não mexe no outro. Abre na aba
// do futebol, ou na da NBA se só houver perna da NBA. Perna
// antiga sem `sport` é futebol, como sempre foi. Sincronização
// com o servidor e aviso de escalação não mudam: limpar um
// esporte é só tirar aquelas pernas da seleção, pelo mesmo
// caminho de antes.
const SPORT_SECTIONS: { sport: Sport; title: string; ofLabel: string }[] = [
  { sport: "futebol", title: "Futebol", ofLabel: "de futebol" },
  { sport: "nba", title: "NBA", ofLabel: "da NBA" },
];

export function TicketPanel({
  picks,
  onClose,
  matches,
  loaded,
  nbaMatches,
  nbaLoaded,
  onRemove,
  onClearSport,
  onLineChange,
  onOpenMatch,
  onOpenNbaMatch,
}: {
  picks: TicketPick[];
  onClose: () => void;
  matches: Match[];
  loaded: boolean;
  nbaMatches: NbaMatch[];
  nbaLoaded: boolean;
  onRemove: (id: string) => void;
  onClearSport: (sport: Sport) => void;
  onLineChange: (id: string, line: number) => void;
  onOpenMatch: (id: number) => void;
  onOpenNbaMatch: (id: number) => void;
}) {
  const [copyFailed, setCopyFailed] = useState(false);
  const [confirmClear, setConfirmClear] = useState<Sport | null>(null);
  // Aba aberta do bilhete: futebol, salvo se só houver perna da
  // NBA. O painel monta a cada abertura, então a escolha vale
  // para aquela abertura; trocar de aba não mexe na seleção.
  const [activeSport, setActiveSport] = useState<Sport>(() =>
    picks.some((pick) => (pick.sport ?? "futebol") === "futebol") ||
    !picks.some((pick) => pick.sport === "nba")
      ? "futebol"
      : "nba",
  );
  const resolved = picks.map((pick) => ({
    pick,
    ...resolveTicketPick(pick, matches, loaded, nbaMatches, nbaLoaded),
  }));
  const alerts = resolved.filter((r) => r.alert !== null).length;
  const bySport = SPORT_SECTIONS.map((section) => ({
    ...section,
    rows: resolved.filter(
      (r) => (r.pick.sport ?? "futebol") === section.sport,
    ),
  }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Mexeu na seleção (adicionou, removeu, limpou), o "Limpar
  // mesmo?" pendente cai: confirmação vale só para o toque
  // seguinte, na seleção que está na tela.
  useEffect(() => {
    setConfirmClear(null);
  }, [picks.length]);

  const copySection = async (section: (typeof bySport)[number]) => {
    const lines = section.rows.map(({ pick, alert, hits, games }, i) => {
      const market =
        pick.statLabel.charAt(0).toLowerCase() + pick.statLabel.slice(1);
      const status = alert ? ` [${alert.label}]` : "";
      return `${i + 1}. ${pick.playerName} (${displayTeamName(pick.teamName)}) — ${ticketSideLabel(pick).toLowerCase()} ${fmt1(pick.line)} ${market} · ${hits} de ${games} · ${displayTeamName(pick.homeTeam)} × ${displayTeamName(pick.awayTeam)}, ${dateLabel(pick.date)} ${kickoffLabel(pick.kickoff)}${status}`;
    });
    const ok = await copyText(
      [`Bilhete — ${section.title}`, ...lines].join("\n"),
    );
    setCopyFailed(!ok);
    if (ok)
      window.dispatchEvent(
        new CustomEvent(COPIED_EVENT, {
          detail: `Bilhete ${section.ofLabel} copiado`,
        }),
      );
  };

  // Só a aba aberta aparece; a outra fica na contagem da aba
  // dela (com o alerta, se tiver), sem empilhar as duas.
  const section =
    bySport.find((s) => s.sport === activeSport) ??
    bySport[0] ?? {
      sport: "futebol" as Sport,
      title: "Futebol",
      ofLabel: "de futebol",
      rows: [],
    };
  const confirming = confirmClear === section.sport;

  return (
    <div
      className="fixed inset-0 z-40"
      role="dialog"
      aria-modal="true"
      aria-label="Bilhete, jogadores selecionados"
    >
      {/* Tocar fora fecha; o controle acessível é o Fechar do
          painel (e Esc), sem duplicar o nome. */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/35"
      />
      <div className="absolute inset-x-0 bottom-0 pb-safe">
        <div className="mx-auto w-full max-w-[760px] px-[14px] pb-[10px]">
          <section className="flex max-h-[72vh] flex-col rounded-[3px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_-6px_24px_rgba(0,0,0,0.16)]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--border-soft)] px-3 py-2">
              <h2 className="text-[13px] font-semibold whitespace-nowrap">
                Bilhete · {picks.length}{" "}
                {picks.length === 1 ? "selecionado" : "selecionados"}
              </h2>
              {alerts > 0 && (
                <span className="text-[11.5px] whitespace-nowrap text-[var(--red-text)]">
                  {alerts} {alerts === 1 ? "com alerta" : "com alertas"}
                </span>
              )}
              <span className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar o bilhete"
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-[3px] border border-[var(--border)] px-2.5 text-[12px] font-semibold text-[var(--text)] ${FOCUS_RING}`}
                >
                  <X strokeWidth={1.5} className="h-3.5 w-3.5" aria-hidden="true" />
                  Fechar
                </button>
              </span>
            </div>
            {copyFailed && (
              <p
                className="px-3 pt-1.5 text-[11.5px] text-[var(--orange-text)]"
                role="status"
              >
                Não copiou. Toque de novo para tentar.
              </p>
            )}
            {picks.length === 0 ? (
              <p className="px-3 py-4 text-[12.5px] leading-snug text-[var(--dim)]">
                Nenhum jogador selecionado. Abra um jogo, escolha o
                mercado e toque em{" "}
                <strong className="font-semibold text-[var(--text)]">
                  + Bilhete
                </strong>{" "}
                no jogador — ele aparece aqui, na aba do esporte
                dele.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[var(--border-soft)] px-3">
                  <nav className="flex gap-4" aria-label="Abas do bilhete">
                    {bySport.map((tabSection) => {
                      const tabAlerts = tabSection.rows.filter(
                        (r) => r.alert !== null,
                      ).length;
                      const active = tabSection.sport === activeSport;
                      return (
                        <button
                          key={tabSection.sport}
                          type="button"
                          aria-pressed={active}
                          aria-label={`Bilhete ${tabSection.ofLabel}, ${tabSection.rows.length} ${tabSection.rows.length === 1 ? "selecionado" : "selecionados"}${tabAlerts > 0 ? `, ${tabAlerts} ${tabAlerts === 1 ? "com alerta" : "com alertas"}` : ""}`}
                          onClick={() => {
                            setActiveSport(tabSection.sport);
                            setConfirmClear(null);
                          }}
                          className={`relative min-h-[36px] px-0.5 text-[13px] whitespace-nowrap ${FOCUS_RING} ${
                            active
                              ? "font-semibold text-[var(--text)]"
                              : "text-[var(--dim)]"
                          }`}
                        >
                          {tabSection.title} · {tabSection.rows.length}
                          {tabAlerts > 0 && (
                            <span className="text-[11px] font-normal text-[var(--red-text)]">
                              {" "}
                              · {tabAlerts}{" "}
                              {tabAlerts === 1 ? "alerta" : "alertas"}
                            </span>
                          )}
                          {active && (
                            <span
                              className="absolute right-0 -bottom-px left-0 h-0.5 bg-[var(--accent)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </nav>
                  {section.rows.length > 0 && (
                    <span className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (confirming) {
                            onClearSport(section.sport);
                            setConfirmClear(null);
                          } else {
                            setConfirmClear(section.sport);
                          }
                        }}
                        aria-label={
                          confirming
                            ? `Confirmar limpar os selecionados ${section.ofLabel}`
                            : `Limpar os selecionados ${section.ofLabel}`
                        }
                        className={`inline-flex min-h-[28px] items-center rounded-[3px] border px-2 text-[11.5px] ${FOCUS_RING} ${
                          confirming
                            ? "border-[var(--red)] font-semibold text-[var(--red-text)]"
                            : "border-[var(--border)] text-[var(--dim)]"
                        }`}
                      >
                        {confirming ? "Limpar mesmo?" : "Limpar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copySection(section)}
                        aria-label={`Copiar os selecionados ${section.ofLabel}, ${section.rows.length} ${section.rows.length === 1 ? "jogador" : "jogadores"}`}
                        className={`inline-flex min-h-[28px] items-center rounded-[3px] border border-[var(--border)] px-2 text-[11.5px] text-[var(--dim)] ${FOCUS_RING}`}
                      >
                        Copiar
                      </button>
                    </span>
                  )}
                </div>
                <div className="min-h-0 overflow-y-auto">
                  <section
                    aria-label={`Selecionados ${section.ofLabel}, ${section.rows.length}`}
                  >
                    {section.rows.length === 0 ? (
                      <p className="px-3 py-3 text-[12px] text-[var(--dim)]">
                        Nenhum selecionado {section.ofLabel}.
                      </p>
                    ) : (
                      <ul>
                        {section.rows.map(
                          ({ pick, alert, hits, games, matchId }, i) => (
                            <li
                              key={pick.id}
                              className="flex gap-2 border-b border-[var(--border-soft)] px-3 py-2 last:border-b-0"
                            >
                              <span
                                className="w-5 shrink-0 pt-px text-center text-[12.5px] font-semibold text-[var(--dim)]"
                                aria-hidden="true"
                              >
                                {i + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                  <span className="text-[13px] leading-tight font-semibold break-words whitespace-normal">
                                    {pick.playerName}
                                  </span>
                                  <span className="text-[11px] whitespace-nowrap text-[var(--dim)]">
                                    {displayTeamName(pick.teamName)}
                                  </span>
                                  {alert && (
                                    <span
                                      className={`rounded-[2px] border px-1.5 py-[2.5px] text-[10px] leading-none font-semibold whitespace-nowrap ${
                                        alert.label === "Banco"
                                          ? "border-[var(--bench)] bg-[var(--bench)] font-bold text-[var(--on-bench)]"
                                          : alert.hard
                                            ? "border-[var(--red)] text-[var(--red-text)]"
                                            : "border-[var(--orange)] text-[var(--orange-text)]"
                                      }`}
                                    >
                                      {alert.label}
                                    </span>
                                  )}
                                </div>
                                <p className="pt-0.5 text-[12.5px] leading-snug">
                                  {ticketSideLabel(pick)} {fmt1(pick.line)} ·{" "}
                                  {pick.statLabel} · {hits} de {games}
                                </p>
                                <p className="pt-0.5 text-[11.5px] leading-snug break-words text-[var(--dim)]">
                                  {displayTeamName(pick.homeTeam)} ×{" "}
                                  {displayTeamName(pick.awayTeam)} ·{" "}
                                  {leagueLabel(pick.league)} ·{" "}
                                  {dateLabel(pick.date)} ·{" "}
                                  {kickoffLabel(pick.kickoff)}
                                </p>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <span
                                  className="flex items-center overflow-hidden rounded-[3px] border border-[var(--border)]"
                                  role="group"
                                  aria-label={`Linha de ${pick.playerName}`}
                                >
                                  <button
                                    type="button"
                                    disabled={pick.line <= 0.5}
                                    onClick={() =>
                                      onLineChange(
                                        pick.id,
                                        Math.round((pick.line - 0.5) * 10) /
                                          10,
                                      )
                                    }
                                    aria-label={`Diminuir a linha de ${pick.playerName}`}
                                    className={`grid h-8 w-8 place-items-center text-[15px] text-[var(--dim)] disabled:opacity-35 ${FOCUS_RING}`}
                                  >
                                    −
                                  </button>
                                  <span className="min-w-[34px] text-center text-[12.5px] font-semibold">
                                    {fmt1(pick.line)}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={
                                      pick.line >=
                                      (pick.sport === "nba" ? 60.5 : 9.5)
                                    }
                                    onClick={() =>
                                      onLineChange(
                                        pick.id,
                                        Math.round((pick.line + 0.5) * 10) /
                                          10,
                                      )
                                    }
                                    aria-label={`Aumentar a linha de ${pick.playerName}`}
                                    className={`grid h-8 w-8 place-items-center text-[15px] text-[var(--dim)] disabled:opacity-35 ${FOCUS_RING}`}
                                  >
                                    +
                                  </button>
                                </span>
                                <span className="flex items-center gap-1">
                                  {matchId !== null && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onClose();
                                        if (pick.sport === "nba")
                                          onOpenNbaMatch(matchId);
                                        else onOpenMatch(matchId);
                                      }}
                                      aria-label={`Ver ${displayTeamName(pick.homeTeam)} x ${displayTeamName(pick.awayTeam)}`}
                                      className={`grid h-8 w-8 place-items-center rounded-[3px] text-[var(--dim)] ${FOCUS_RING}`}
                                    >
                                      <span aria-hidden="true">›</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onRemove(pick.id)}
                                    aria-label={`Remover ${pick.playerName} do bilhete`}
                                    className={`grid h-8 w-8 place-items-center rounded-[3px] text-[var(--dim)] ${FOCUS_RING}`}
                                  >
                                    <X
                                      strokeWidth={1.5}
                                      className="h-4 w-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                </span>
                              </div>
                            </li>
                          ),
                        )}
                      </ul>
                    )}
                  </section>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

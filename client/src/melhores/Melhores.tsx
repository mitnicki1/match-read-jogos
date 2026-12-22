import { type AnyBestCard } from "../algorithms/best";
import { fmt1 } from "../algorithms/core";
import { type NbaBestMarketKey } from "../algorithms/nba";
import { TicketButton } from "../bilhete/botoes";
import { DestaqueTag, RegularSeal } from "../compartilhados/sequencia-e-selos";
import { FOCUS_RING, type Sport, displayTeamName, kickoffLabel, leagueLabel } from "../utilidades/texto-e-datas";

// Melhores em abas separadas por esporte (ordem do usuário,
// 2026-12-22: Melhores de NBA e de futebol em abas separadas,
// não uma embaixo da outra): dentro da aba Melhores, Futebol |
// NBA troca o esporte — dia, filtros e cards seguem os do
// esporte aberto, um de cada vez. Mesmo sublinhado fino das
// abas Jogos | Melhores, um degrau menor.
export function BestSportTabs({
  sport,
  onSportChange,
}: {
  sport: Sport;
  onSportChange: (sport: Sport) => void;
}) {
  return (
    <nav
      className="mt-1 flex gap-4 border-b border-[var(--border-soft)]"
      aria-label="Melhores por esporte"
    >
      {(
        [
          ["futebol", "Futebol", "Melhores de futebol"],
          ["nba", "NBA", "Melhores da NBA"],
        ] as [Sport, string, string][]
      ).map(([value, label, ariaLabel]) => (
        <button
          key={value}
          type="button"
          aria-pressed={sport === value}
          aria-label={ariaLabel}
          onClick={() => onSportChange(value)}
          className={`relative min-h-[32px] px-0.5 text-[12.5px] ${FOCUS_RING} ${
            sport === value
              ? "font-semibold text-[var(--text)]"
              : "text-[var(--dim)]"
          }`}
        >
          {label}
          {sport === value && (
            <span
              className="absolute right-0 -bottom-px left-0 h-0.5 bg-[var(--accent)]"
              aria-hidden="true"
            />
          )}
        </button>
      ))}
    </nav>
  );
}

// Filtros das Melhores da NBA (ordem do usuário, 2026-12-18),
// dentro da própria aba, no padrão compacto da lista: chips retos
// pequenos de mercado (rótulos curtos) e lista dos jogos do dia
// (confronto inteiro, ex. Nets × Magic — correção do mesmo dia:
// filtrar pelo jogo, não por time isolado), seleção única em cada
// um; Limpar volta os dois para Todos. Só aparecem na NBA — as
// Melhores do futebol não mudam.
export const NBA_BEST_MARKET_FILTERS: {
  key: NbaBestMarketKey | "todos";
  label: string;
}[] = [
  { key: "todos", label: "Todos" },
  { key: "points", label: "Pontos" },
  { key: "assists", label: "Assistências" },
  { key: "rebounds", label: "Rebotes" },
  { key: "threeAttempts", label: "Tent. 3" },
  { key: "twoAttempts", label: "Tent. 2" },
  { key: "threeMade", label: "3 conv." },
  { key: "twoMade", label: "2 conv." },
  // Mercados só das Melhores (2026-12-19; Pt+Reb em 2026-12-20,
  // rótulo curto como o usuário chamou — no card sai "Pontos +
  // rebotes" por extenso).
  { key: "personalFouls", label: "Faltas pessoais" },
  { key: "freeThrowsMade", label: "Lances livres" },
  { key: "pointsRebounds", label: "Pt+Reb" },
];

export function NbaBestFilters({
  market,
  onMarketChange,
  games,
  game,
  onGameChange,
  filterActive,
  onClear,
}: {
  market: NbaBestMarketKey | "todos";
  onMarketChange: (market: NbaBestMarketKey | "todos") => void;
  games: { id: number; label: string; kickoff: string }[];
  game: number | null;
  onGameChange: (game: number | null) => void;
  filterActive: boolean;
  onClear: () => void;
}) {
  return (
    <div className="pt-3">
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label="Filtrar por mercado"
      >
        {NBA_BEST_MARKET_FILTERS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={market === option.key}
            aria-label={`Filtrar por mercado: ${option.label}`}
            onClick={() => onMarketChange(option.key)}
            className={`inline-flex min-h-[32px] items-center rounded-[3px] border px-2.5 text-[12px] whitespace-nowrap ${FOCUS_RING} ${
              market === option.key
                ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
                : "border-[var(--border)] text-[var(--dim)]"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5 pt-1.5">
        <label className="sr-only" htmlFor="nba-best-game-filter">
          Filtrar por jogo
        </label>
        <select
          id="nba-best-game-filter"
          aria-label="Filtrar por jogo"
          value={game ?? ""}
          onChange={(e) =>
            onGameChange(e.target.value ? Number(e.target.value) : null)
          }
          className={`min-h-[32px] min-w-0 flex-1 rounded-[3px] border bg-[var(--surface)] px-2 text-[12.5px] ${FOCUS_RING} ${
            game !== null
              ? "border-[var(--accent)] font-semibold text-[var(--text)]"
              : "border-[var(--border)] text-[var(--dim)]"
          }`}
        >
          <option value="">Todos os jogos</option>
          {games.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label} · {kickoffLabel(option.kickoff)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onClear}
          disabled={!filterActive}
          aria-label="Limpar filtros"
          className={`inline-flex min-h-[32px] shrink-0 items-center rounded-[3px] border px-2.5 text-[12px] whitespace-nowrap ${FOCUS_RING} ${
            filterActive
              ? "border-[var(--border)] text-[var(--dim)]"
              : "border-[var(--border-soft)] text-[var(--faint)] opacity-60"
          }`}
        >
          Limpar
        </button>
      </div>
    </div>
  );
}

// Aba Melhores: as melhores médias do dia selecionado, independente
// do mercado, só jogos que ainda não começaram (best.ts). Lista
// rolável, sem teto por jogo nem por jogador; cada card entra no
// bilhete pelo "+ Bilhete" dele, no mercado/lado/linha do card, e
// tocar de novo tira. Na NBA, `cards` já vem filtrado por mercado/
// jogo e `totalCards` é o total do dia, para a contagem discreta
// "X de Y médias" e o vazio do filtro com caminho para limpar.
export function BestSection({
  cards,
  totalCards,
  emptyText,
  example,
  onClearFilters,
  isSelected,
  onToggle,
}: {
  cards: AnyBestCard[];
  totalCards?: number;
  emptyText: string;
  example?: boolean;
  onClearFilters?: () => void;
  isSelected: (card: AnyBestCard) => boolean;
  onToggle: (card: AnyBestCard) => void;
}) {
  const filteredEmpty =
    cards.length === 0 && (totalCards ?? 0) > 0 && onClearFilters;
  return (
    <section aria-label="Melhores médias do dia">
      <p
        className="pt-3 pb-0.5 text-[11px] whitespace-nowrap text-[var(--faint)]"
        role="status"
      >
        {totalCards !== undefined && totalCards !== cards.length
          ? `${cards.length} de ${totalCards} ${totalCards === 1 ? "média" : "médias"}`
          : `${cards.length} ${cards.length === 1 ? "média" : "médias"}`}
      </p>
      {cards.length === 0 ? (
        <div className="py-6 text-center">
          {filteredEmpty ? (
            <>
              <p className="text-[13px] font-medium">
                Nenhuma média neste filtro.
              </p>
              <button
                type="button"
                onClick={onClearFilters}
                aria-label="Limpar filtros e ver todas as médias"
                className={`mt-2 inline-flex min-h-[32px] items-center rounded-[3px] border border-[var(--border)] px-3 text-[12.5px] text-[var(--dim)] ${FOCUS_RING}`}
              >
                Limpar filtros
              </button>
            </>
          ) : (
            <>
              <p className="text-[13px] font-medium">{emptyText}</p>
              <p className="pt-1 text-[13px] text-[var(--dim)]">
                Só entram jogos que ainda não começaram, com jogador
                disponível.
              </p>
            </>
          )}
        </div>
      ) : (
        <ul className="mt-1.5 space-y-2">
          {cards.map((card) => (
            <BestCardView
              key={card.id}
              card={card}
              selected={isSelected(card)}
              onToggle={() => onToggle(card)}
            />
          ))}
        </ul>
      )}
      {example && (
        <p className="pt-3 text-[11px] text-[var(--faint)]">
          dados de exemplo
        </p>
      )}
    </section>
  );
}

export function BestCardView({
  card,
  selected,
  onToggle,
}: {
  card: AnyBestCard;
  selected: boolean;
  onToggle: () => void;
}) {
  const sideLabel = card.side === "under" ? "Menos de" : "Mais de";
  const marketLower =
    card.statLabel.charAt(0).toLowerCase() + card.statLabel.slice(1);
  const phrase =
    card.side === "under"
      ? `Ficou abaixo de ${fmt1(card.line)} em ${marketLower} em ${card.hits} dos últimos ${card.games} jogos (média ${fmt1(card.average)}).`
      : `Passou de ${fmt1(card.line)} em ${marketLower} em ${card.hits} dos últimos ${card.games} jogos (média ${fmt1(card.average)}).`;
  const ratio = card.games > 0 ? card.hits / card.games : 0;
  // Apelido de clube (Milan, Inter) é do futebol; time da NBA sai
  // como salvo (Spurs não vira Tottenham).
  const homeName =
    card.sport === "futebol" ? displayTeamName(card.homeTeam) : card.homeTeam;
  const awayName =
    card.sport === "futebol" ? displayTeamName(card.awayTeam) : card.awayTeam;
  const scoreClass =
    ratio >= 0.7
      ? "border-[var(--green)] text-[var(--green-text)]"
      : ratio >= 0.5
        ? "border-[var(--orange)] text-[var(--orange-text)]"
        : "border-[var(--red)] text-[var(--red-text)]";
  return (
    <li
      aria-label={`${card.playerName}${card.position ? `, ${card.position}` : ""}, ${homeName} x ${awayName}, às ${kickoffLabel(card.kickoff)}. ${phrase}`}
      className={`rounded-[3px] border px-2.5 py-2 break-words ${
        card.highlighted
          ? "border-[var(--highlight)] bg-[var(--highlight-soft)]"
          : "border-[var(--border)] bg-[var(--surface-alt)]"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="min-w-0 text-[13px] leading-tight font-semibold break-words whitespace-normal">
          {card.playerName}
        </span>
        {card.position && (
          <span className="text-[11px] whitespace-nowrap text-[var(--dim)]">
            {card.position}
          </span>
        )}
        <span
          className={`ml-auto rounded-[2px] border px-1.5 py-[2.5px] text-[11px] leading-none font-semibold whitespace-nowrap ${
            card.side === "under"
              ? "border-[var(--red)] text-[var(--red-text)]"
              : "border-[var(--green)] text-[var(--green-text)]"
          }`}
        >
          {sideLabel} {fmt1(card.line)}
        </span>
      </div>
      <p className="pt-0.5 text-[11.5px] leading-snug break-words text-[var(--dim)]">
        {homeName} <span aria-hidden="true">×</span> {awayName}
        {card.sport === "futebol" && <> · {leagueLabel(card.league)}</>} ·{" "}
        {kickoffLabel(card.kickoff)}
        {card.substituteOf && (
          <> · provável substituto de {card.substituteOf}</>
        )}
      </p>
      <p className="pt-1.5 text-[12.5px] leading-snug">{phrase}</p>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-2">
        <span className="text-[11.5px] font-medium whitespace-nowrap">
          {card.statLabel}
        </span>
        {card.regular && <RegularSeal regular={card.regular} />}
        {card.highlighted && <DestaqueTag />}
        <span
          className={`ml-auto rounded-[2px] border px-1.5 py-[2.5px] text-[11px] leading-none font-semibold whitespace-nowrap ${scoreClass}`}
          aria-hidden="true"
        >
          {card.hits}/{card.games}
        </span>
      </div>
      <div className="flex items-center gap-2.5 pt-2">
        <span className="flex min-w-0 flex-1 gap-[3px]" aria-hidden="true">
          {card.sequence.map((v, i) => {
            const hit = card.side === "under" ? v < card.line : v > card.line;
            return (
              <span
                key={i}
                className={`h-[5px] min-w-0 flex-1 rounded-[2px] ${
                  hit ? "bg-[var(--green)]" : "bg-[var(--red)]"
                }`}
              />
            );
          })}
        </span>
        <TicketButton
          selected={selected}
          playerName={card.playerName}
          statLabel={card.statLabel}
          detail={`${sideLabel.toLowerCase()} ${fmt1(card.line)}`}
          onToggle={onToggle}
        />
      </div>
    </li>
  );
}

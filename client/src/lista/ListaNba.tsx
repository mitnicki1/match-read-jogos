import { type AnyBestCard } from "../algorithms/best";
import { type NbaBestMarketKey, type NbaMatch, nbaFinished, nbaUnavailableCount } from "../algorithms/nba";
import { type TicketPick } from "../bilhete/bilhete";
import { TicketOpenButton } from "../bilhete/botoes";
import { SportToggle, type Theme, ThemeToggle } from "../compartilhados/tema-e-esporte";
import { ListTabs } from "../lista/ListTabs";
import { BestSection, BestSportTabs, NbaBestFilters } from "../melhores/Melhores";
import { FOCUS_RING, type Sport, dateLabel, dayLineLabel, dayStripLabel, dayStripSub, fullDateLabel, kickoffLabel, todaySaoPaulo } from "../utilidades/texto-e-datas";
import { ChevronDown, Search, Star, X } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";

export function ListaNba({
  sport, changeSport, changeBestSport, theme, setTheme, ticket, ticketAlerts, setTicketOpen, nbaMatches, nbaSearching, nbaDay, nbaDays, setNbaDay, tab, changeTab, nbaRefresh, nbaQuery, nbaHasExample, nbaBestMarket, setNbaBestMarket, nbaBestGames, nbaBestGame, setNbaBestGame, nbaBestFilterActive, clearNbaBestFilters, visibleBestCards, bestCards, bestEmptyText, ticketIds, bestTicketPick, toggleTicketPick, nbaFavOnly, setNbaFavOnly, nbaSearchOpen, nbaSearch, setNbaSearchOpen, setNbaSearch, nbaDayMatches, nbaGroups, nbaCollapsed, setNbaCollapsed, isFavoriteNbaMatch, openNbaMatch, toggleNbaFavorite, now,
}: {
  sport: Sport; changeSport: (sport: Sport) => void;
  changeBestSport: (sport: Sport) => void; theme: Theme;
  setTheme: Dispatch<SetStateAction<Theme>>; ticket: TicketPick[];
  ticketAlerts: number; setTicketOpen: Dispatch<SetStateAction<boolean>>;
  nbaMatches: NbaMatch[]; nbaSearching: boolean; nbaDay: string | null;
  nbaDays: string[]; setNbaDay: Dispatch<SetStateAction<string | null>>;
  tab: "jogos" | "melhores"; changeTab: (tab: "jogos" | "melhores") => void;
  nbaRefresh: { isPending: boolean };
  nbaQuery: { isPending: boolean; error: unknown }; nbaHasExample: boolean;
  nbaBestMarket: NbaBestMarketKey | "todos";
  setNbaBestMarket: Dispatch<SetStateAction<NbaBestMarketKey | "todos">>;
  nbaBestGames: { id: number; label: string; kickoff: string }[];
  nbaBestGame: number | null;
  setNbaBestGame: Dispatch<SetStateAction<number | null>>;
  nbaBestFilterActive: boolean; clearNbaBestFilters: () => void;
  visibleBestCards: AnyBestCard[]; bestCards: AnyBestCard[];
  bestEmptyText: string; ticketIds: Set<string>;
  bestTicketPick: (card: AnyBestCard) => TicketPick;
  toggleTicketPick: (pick: TicketPick) => void; nbaFavOnly: boolean;
  setNbaFavOnly: Dispatch<SetStateAction<boolean>>; nbaSearchOpen: boolean;
  nbaSearch: string; setNbaSearchOpen: Dispatch<SetStateAction<boolean>>;
  setNbaSearch: Dispatch<SetStateAction<string>>;
  nbaDayMatches: NbaMatch[];
  nbaGroups: { key: string; date: string; games: NbaMatch[] }[];
  nbaCollapsed: Set<string>;
  setNbaCollapsed: Dispatch<SetStateAction<Set<string>>>;
  isFavoriteNbaMatch: (m: NbaMatch) => boolean;
  openNbaMatch: (id: number) => void;
  toggleNbaFavorite: (m: NbaMatch) => void;
  now: { date: string; minutes: number };
}) {
  return (
    <>
          <header>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-[var(--border)] pt-0.5 pb-2.5">
              <SportToggle sport={sport} onSportChange={changeSport} />
              <h1 className="order-3 min-w-0 basis-full truncate text-[12.5px] font-normal text-[var(--dim)] min-[560px]:order-none min-[560px]:flex-1 min-[560px]:basis-auto">
                Desempenho dos jogadores, jogo a jogo
              </h1>
              <ThemeToggle theme={theme} onThemeChange={setTheme} />
              <TicketOpenButton
                count={ticket.length}
                alerts={ticketAlerts}
                onOpen={() => setTicketOpen(true)}
              />
            </div>
            {nbaMatches.length > 0 && !nbaSearching && (
              <p className="mt-3.5 text-[12.5px] text-[var(--dim)]">
                {dayLineLabel(nbaDay ?? todaySaoPaulo())}
              </p>
            )}
            {nbaMatches.length > 0 && !nbaSearching && (
              <nav
                className="mt-2 grid border-b border-[var(--border-soft)]"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(nbaDays.length, 1)}, minmax(0, 1fr))`,
                }}
                aria-label="Dias"
              >
                {nbaDays.map((d, dayIndex) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={nbaDay === d}
                    onClick={() => setNbaDay(d)}
                    aria-label={fullDateLabel(d)}
                    className={`relative min-w-0 px-0.5 py-[5px] text-center ${dayIndex > 0 ? "border-l border-[var(--border-soft)]" : ""} ${FOCUS_RING} ${
                      nbaDay === d ? "text-[var(--text)]" : "text-[var(--dim)]"
                    }`}
                  >
                    <span className={`block text-[12px] leading-tight break-words ${nbaDay === d ? "font-semibold" : "font-normal"}`}>
                      {dayStripLabel(d, nbaDays.length > 5)}
                    </span>
                    <span className="mt-px block text-[9.5px] leading-tight break-words text-[var(--faint)]">
                      {dayStripSub(d, nbaDays.length > 5)}
                    </span>
                    {nbaDay === d && (
                      <span
                        className="absolute right-[18%] -bottom-px left-[18%] h-0.5 bg-[var(--accent)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ))}
              </nav>
            )}
            <ListTabs tab={tab} onTabChange={changeTab} />
            {tab === "melhores" && (
              <BestSportTabs sport={sport} onSportChange={changeBestSport} />
            )}
          </header>

          {nbaRefresh.isPending && nbaHasExample && (
            <p className="pt-2 text-xs text-[var(--dim)]" role="status">
              Buscando os jogos da NBA… eles aparecem aqui automaticamente
              quando ficarem prontos.
            </p>
          )}
          {nbaQuery.isPending && (
            <p className="py-4 text-center text-xs text-[var(--dim)]">
              Carregando jogos…
            </p>
          )}
          {nbaQuery.error && (
            <p className="py-6 text-center text-xs text-[var(--dim)]">
              Não foi possível carregar os jogos agora.
            </p>
          )}
          {!nbaQuery.isPending && !nbaQuery.error && nbaMatches.length === 0 && (
            <div className="py-6 text-center">
              <p className="text-sm font-medium">
                Nenhum jogo da NBA nos próximos 7 dias.
              </p>
            </div>
          )}

          {nbaMatches.length > 0 && tab === "melhores" && (
            <>
              <NbaBestFilters
                market={nbaBestMarket}
                onMarketChange={setNbaBestMarket}
                games={nbaBestGames}
                game={nbaBestGame}
                onGameChange={setNbaBestGame}
                filterActive={nbaBestFilterActive}
                onClear={clearNbaBestFilters}
              />
              <BestSection
                cards={visibleBestCards}
                totalCards={bestCards.length}
                emptyText={bestEmptyText}
                example={nbaHasExample}
                onClearFilters={
                  nbaBestFilterActive ? clearNbaBestFilters : undefined
                }
                isSelected={(card) => ticketIds.has(bestTicketPick(card).id)}
                onToggle={(card) => toggleTicketPick(bestTicketPick(card))}
              />
            </>
          )}

          {nbaMatches.length > 0 && tab === "jogos" && (
            <>
              <div className="flex flex-wrap items-center gap-1.5 pt-3 pb-0.5">
                <button
                  type="button"
                  aria-pressed={!nbaFavOnly}
                  onClick={() => setNbaFavOnly(false)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[3px] border px-3 text-[12.5px] ${FOCUS_RING} ${
                    !nbaFavOnly
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
                      : "border-[var(--border)] text-[var(--dim)]"
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  aria-pressed={nbaFavOnly}
                  onClick={() => setNbaFavOnly(true)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[3px] border px-3 text-[12.5px] ${FOCUS_RING} ${
                    nbaFavOnly
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
                      : "border-[var(--border)] text-[var(--dim)]"
                  }`}
                >
                  <Star
                    strokeWidth={1.6}
                    className={`h-3.5 w-3.5 ${nbaFavOnly ? "fill-[var(--amber)] text-[var(--amber)]" : ""}`}
                    aria-hidden="true"
                  />
                  Favoritos
                </button>
                <span className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    aria-expanded={nbaSearchOpen || nbaSearching}
                    aria-label="Buscar time"
                    onClick={() => {
                      if (nbaSearchOpen || nbaSearching) {
                        setNbaSearch("");
                        setNbaSearchOpen(false);
                      } else {
                        setNbaSearchOpen(true);
                      }
                    }}
                    className={`grid h-[34px] w-9 place-items-center rounded-[3px] border border-[var(--border)] text-[var(--dim)] ${FOCUS_RING}`}
                  >
                    <Search strokeWidth={1.5} className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="text-[11px] whitespace-nowrap text-[var(--faint)]">
                    {nbaDayMatches.length}{" "}
                    {nbaDayMatches.length === 1 ? "jogo" : "jogos"}
                  </span>
                </span>
              </div>

              {(nbaSearchOpen || nbaSearching) && (
                <div className="pb-1">
                  <label className="flex items-center gap-2 border-b border-[var(--border)]">
                    <Search strokeWidth={1.4} className="h-3.5 w-3.5 shrink-0 text-[var(--dim)]" aria-hidden="true" />
                    <span className="sr-only">Buscar time</span>
                    <input
                      type="search"
                      autoFocus={nbaSearchOpen && !nbaSearching}
                      value={nbaSearch}
                      onChange={(e) => setNbaSearch(e.target.value)}
                      placeholder="Buscar time…"
                      aria-label="Buscar time"
                      className="min-h-8 w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-[var(--faint)]"
                    />
                    {nbaSearching && (
                      <button
                        type="button"
                        onClick={() => setNbaSearch("")}
                        aria-label="Limpar busca"
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-[2px] text-[var(--dim)] ${FOCUS_RING}`}
                      >
                        <X strokeWidth={1.4} className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </label>
                  {nbaSearching && (
                    <p className="pt-1.5 text-[11.5px] text-[var(--dim)]" role="status">
                      {nbaDayMatches.length}{" "}
                      {nbaDayMatches.length === 1
                        ? "jogo encontrado"
                        : "jogos encontrados"}{" "}
                      em todos os dias
                    </p>
                  )}
                </div>
              )}

              {nbaGroups.map((g) => {
                const isCollapsed = nbaCollapsed.has(g.key);
                return (
                  <section
                    key={g.key}
                    aria-label={`NBA${nbaSearching ? `, ${dateLabel(g.date)}` : ""}`}
                  >
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      aria-label={`${isCollapsed ? "Expandir" : "Recolher"} NBA`}
                      onClick={() =>
                        setNbaCollapsed((prev) => {
                          const next = new Set(prev);
                          if (next.has(g.key)) next.delete(g.key);
                          else next.add(g.key);
                          return next;
                        })
                      }
                      className={`mt-4 flex w-full items-center gap-1.5 text-left ${FOCUS_RING}`}
                    >
                      <span className="min-w-0 truncate text-[11.5px] font-semibold text-[var(--dim)]">
                        NBA
                        <span className="font-normal"> · Estados Unidos</span>
                        {nbaSearching && (
                          <span className="font-normal"> · {dateLabel(g.date)}</span>
                        )}
                      </span>
                      <ChevronDown
                        strokeWidth={1.5}
                        className={`h-3.5 w-3.5 shrink-0 text-[var(--dim)] transition-transform ${isCollapsed ? "-rotate-90" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {!isCollapsed && (
                      <ul>
                        {g.games.map((m) => {
                          const unavailable = nbaUnavailableCount(m);
                          const finished = nbaFinished(m, now);
                          const favorite = isFavoriteNbaMatch(m);
                          return (
                            <li
                              key={m.id}
                              className="flex items-center border-b border-[var(--border-soft)]"
                            >
                              <button
                                type="button"
                                onClick={() => openNbaMatch(m.id)}
                                aria-label={`Ver médias de ${m.homeTeam} x ${m.awayTeam}, às ${kickoffLabel(m.kickoff)}${finished ? ", encerrado" : ""}${unavailable > 0 ? `, ${unavailable} ${unavailable === 1 ? "indisponível" : "indisponíveis"}` : ""}${m.example ? ", dados de exemplo" : ""}`}
                                className={`flex min-w-0 flex-1 items-center gap-2.5 px-0.5 py-2.5 text-left text-[13px] active:bg-[var(--accent-soft)] ${FOCUS_RING}`}
                              >
                                <span className="min-w-0 flex-1 truncate">
                                  {m.homeTeam}{" "}
                                  <span className="text-[var(--dim)]">×</span>{" "}
                                  {m.awayTeam}
                                </span>
                                {finished && (
                                  <span
                                    className="shrink-0 text-[11px] whitespace-nowrap text-[var(--dim)]"
                                    aria-hidden="true"
                                  >
                                    Encerrado
                                  </span>
                                )}
                                {unavailable > 0 && (
                                  <span
                                    className="shrink-0 text-[11px] whitespace-nowrap text-[var(--red-text)]"
                                    aria-hidden="true"
                                  >
                                    {unavailable}{" "}
                                    {unavailable === 1
                                      ? "indisponível"
                                      : "indisponíveis"}
                                  </span>
                                )}
                                <span className="shrink-0 text-[12.5px] whitespace-nowrap text-[var(--dim)]">
                                  {kickoffLabel(m.kickoff)}
                                </span>
                                <span className="shrink-0 text-[var(--dim)]" aria-hidden="true">
                                  ›
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-pressed={favorite}
                                aria-label={`${favorite ? "Remover dos favoritos" : "Favoritar"} ${m.homeTeam} x ${m.awayTeam}`}
                                onClick={() => toggleNbaFavorite(m)}
                                className={`grid h-8 w-7 shrink-0 place-items-center rounded-[3px] ${FOCUS_RING}`}
                              >
                                <Star
                                  strokeWidth={1.5}
                                  className={`h-4 w-4 ${
                                    favorite
                                      ? "fill-[var(--amber)] text-[var(--amber)]"
                                      : "text-[var(--star-off)]"
                                  }`}
                                  aria-hidden="true"
                                />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
              {nbaDayMatches.length === 0 && (
                <div className="py-6 text-center">
                  {nbaFavOnly && !nbaSearching ? (
                    <>
                      <p className="text-[13px] font-medium">
                        Nenhum favorito neste dia
                      </p>
                      <p className="pt-1 text-[13px] text-[var(--dim)]">
                        Toque na estrela de um jogo para ele aparecer aqui.
                      </p>
                    </>
                  ) : (
                    <p className="text-[13px] text-[var(--dim)]">
                      {nbaSearching
                        ? `Nenhum jogo com “${nbaSearch.trim()}”. Confira a grafia ou limpe a busca.`
                        : "Nenhum jogo neste dia."}
                    </p>
                  )}
                </div>
              )}
              {nbaHasExample && (
                <p className="pt-3 text-[11px] text-[var(--faint)]">
                  dados de exemplo
                </p>
              )}
            </>
          )}
    </>
  );
}

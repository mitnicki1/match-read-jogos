import { type AnyBestCard } from "../algorithms/best";
import { type Match, unavailableCount } from "../algorithms/football";
import { type TicketPick } from "../bilhete/bilhete";
import { TicketOpenButton } from "../bilhete/botoes";
import { SportToggle, type Theme, ThemeToggle } from "../compartilhados/tema-e-esporte";
import { ListTabs } from "../lista/ListTabs";
import { BestSection, BestSportTabs } from "../melhores/Melhores";
import { FOCUS_RING, type Sport, dateLabel, dayLineLabel, dayStripLabel, dayStripSub, displayTeamName, fullDateLabel, isFavoriteTeam, isFinishedMatch, kickoffLabel, leagueCountry, leagueLabel, todaySaoPaulo } from "../utilidades/texto-e-datas";
import { ChevronDown, Search, Star, X } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";

export function ListaFutebol({
  sport, changeSport, changeBestSport, theme, setTheme, ticket, ticketAlerts, setTicketOpen, matches, searching, day, days, setDay, tab, changeTab, fetching, query, bestCards, bestEmptyText, ticketIds, bestTicketPick, toggleTicketPick, favOnly, setFavOnly, searchOpen, search, setSearchOpen, setSearch, dayMatches, dayGroups, collapsed, setCollapsed, isFavoriteMatch, openMatch, toggleFavorite, now,
}: {
  sport: Sport; changeSport: (sport: Sport) => void;
  changeBestSport: (sport: Sport) => void; theme: Theme;
  setTheme: Dispatch<SetStateAction<Theme>>; ticket: TicketPick[];
  ticketAlerts: number; setTicketOpen: Dispatch<SetStateAction<boolean>>;
  matches: Match[]; searching: boolean; day: string | null; days: string[];
  setDay: Dispatch<SetStateAction<string | null>>;
  tab: "jogos" | "melhores"; changeTab: (tab: "jogos" | "melhores") => void;
  fetching: boolean; query: { isPending: boolean; error: unknown };
  bestCards: AnyBestCard[]; bestEmptyText: string; ticketIds: Set<string>;
  bestTicketPick: (card: AnyBestCard) => TicketPick;
  toggleTicketPick: (pick: TicketPick) => void; favOnly: boolean;
  setFavOnly: Dispatch<SetStateAction<boolean>>; searchOpen: boolean;
  search: string; setSearchOpen: Dispatch<SetStateAction<boolean>>;
  setSearch: Dispatch<SetStateAction<string>>; dayMatches: Match[];
  dayGroups: { key: string; league: string; date: string; games: Match[] }[];
  collapsed: Set<string>;
  setCollapsed: Dispatch<SetStateAction<Set<string>>>;
  isFavoriteMatch: (m: Match) => boolean; openMatch: (id: number) => void;
  toggleFavorite: (m: Match) => void;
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
              {sport === "futebol" && matches.length > 0 && !searching && (
                <p className="mt-3.5 text-[12.5px] text-[var(--dim)]">
                  {dayLineLabel(day ?? todaySaoPaulo())}
                </p>
              )}
              {sport === "futebol" && matches.length > 0 && !searching && (
                <nav
                  className="mt-2 grid border-b border-[var(--border-soft)]"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(days.length, 1)}, minmax(0, 1fr))`,
                  }}
                  aria-label="Dias"
                >
                  {days.map((d, dayIndex) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={day === d}
                      onClick={() => setDay(d)}
                      aria-label={fullDateLabel(d)}
                      className={`relative min-w-0 px-0.5 py-[5px] text-center ${dayIndex > 0 ? "border-l border-[var(--border-soft)]" : ""} ${FOCUS_RING} ${
                        day === d ? "text-[var(--text)]" : "text-[var(--dim)]"
                      }`}
                    >
                      <span className={`block text-[12px] leading-tight break-words ${day === d ? "font-semibold" : "font-normal"}`}>
                        {dayStripLabel(d, days.length > 5)}
                      </span>
                      <span className="mt-px block text-[9.5px] leading-tight break-words text-[var(--faint)]">
                        {dayStripSub(d, days.length > 5)}
                      </span>
                      {day === d && (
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

            {fetching && matches.length === 0 && (
              <p className="pt-2 text-xs text-[var(--dim)]" role="status">
                Buscando os próximos jogos… eles aparecem aqui automaticamente quando ficarem
                prontos.
              </p>
            )}

            {query.isPending && (
              <p className="py-4 text-center text-xs text-[var(--dim)]">Carregando jogos…</p>
            )}
            {query.error && (
              <p className="py-6 text-center text-xs text-[var(--dim)]">
                Não foi possível carregar os jogos agora.
              </p>
            )}
            {!query.isPending && !query.error && matches.length === 0 && (
              <div className="py-6 text-center" role={fetching ? "status" : undefined}>
                {fetching ? (
                  <>
                    <p className="text-sm font-medium">Carregando os jogos…</p>
                    <p className="pt-1 text-xs text-[var(--dim)]">
                      A busca está em andamento; os jogos aparecem aqui assim que ficarem prontos.
                    </p>
                  </>
                ) : (
                  <p className="text-sm font-medium">Nenhum jogo nos próximos 7 dias.</p>
                )}
              </div>
            )}

            {matches.length > 0 && tab === "melhores" && (
              <BestSection
                cards={bestCards}
                emptyText={bestEmptyText}
                isSelected={(card) => ticketIds.has(bestTicketPick(card).id)}
                onToggle={(card) => toggleTicketPick(bestTicketPick(card))}
              />
            )}

            {matches.length > 0 && tab === "jogos" && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 pt-3 pb-0.5">
                  <button
                    type="button"
                    aria-pressed={!favOnly}
                    onClick={() => setFavOnly(false)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[3px] border px-3 text-[12.5px] ${FOCUS_RING} ${
                      !favOnly
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
                        : "border-[var(--border)] text-[var(--dim)]"
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    aria-pressed={favOnly}
                    onClick={() => setFavOnly(true)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[3px] border px-3 text-[12.5px] ${FOCUS_RING} ${
                      favOnly
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
                        : "border-[var(--border)] text-[var(--dim)]"
                    }`}
                  >
                    <Star
                      strokeWidth={1.6}
                      className={`h-3.5 w-3.5 ${favOnly ? "fill-[var(--amber)] text-[var(--amber)]" : ""}`}
                      aria-hidden="true"
                    />
                    Favoritos
                  </button>
                  <span className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      aria-expanded={searchOpen || searching}
                      aria-label="Buscar time ou campeonato"
                      onClick={() => {
                        if (searchOpen || searching) {
                          setSearch("");
                          setSearchOpen(false);
                        } else {
                          setSearchOpen(true);
                        }
                      }}
                      className={`grid h-[34px] w-9 place-items-center rounded-[3px] border border-[var(--border)] text-[var(--dim)] ${FOCUS_RING}`}
                    >
                      <Search strokeWidth={1.5} className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="text-[11px] whitespace-nowrap text-[var(--faint)]">
                      {dayMatches.length} {dayMatches.length === 1 ? "jogo" : "jogos"}
                    </span>
                  </span>
                </div>

                {(searchOpen || searching) && (
                  <div className="pb-1">
                    <label className="flex items-center gap-2 border-b border-[var(--border)]">
                      <Search strokeWidth={1.4} className="h-3.5 w-3.5 shrink-0 text-[var(--dim)]" aria-hidden="true" />
                      <span className="sr-only">Buscar time ou campeonato</span>
                      <input
                        type="search"
                        autoFocus={searchOpen && !searching}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar time ou campeonato…"
                        aria-label="Buscar time ou campeonato"
                        className="min-h-8 w-full min-w-0 bg-transparent text-[13px] outline-none placeholder:text-[var(--faint)]"
                      />
                      {searching && (
                        <button
                          type="button"
                          onClick={() => setSearch("")}
                          aria-label="Limpar busca"
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-[2px] text-[var(--dim)] ${FOCUS_RING}`}
                        >
                          <X strokeWidth={1.4} className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </label>
                    {searching && (
                      <p className="pt-1.5 text-[11.5px] text-[var(--dim)]" role="status">
                        {dayMatches.length}{" "}
                        {dayMatches.length === 1 ? "jogo encontrado" : "jogos encontrados"} em
                        todos os dias
                      </p>
                    )}
                  </div>
                )}

                {dayGroups.map((g) => {
                  const country = leagueCountry(g.league);
                  const isCollapsed = collapsed.has(g.key);
                  return (
                    <section
                      key={g.key}
                      aria-label={`${leagueLabel(g.league)}${searching ? `, ${dateLabel(g.date)}` : ""}`}
                      >
                      <button
                        type="button"
                        aria-expanded={!isCollapsed}
                        aria-label={`${isCollapsed ? "Expandir" : "Recolher"} ${leagueLabel(g.league)}`}
                        onClick={() =>
                          setCollapsed((prev) => {
                            const next = new Set(prev);
                            if (next.has(g.key)) next.delete(g.key);
                            else next.add(g.key);
                            return next;
                          })
                        }
                        className={`mt-4 flex w-full items-center gap-1.5 text-left ${FOCUS_RING}`}
                      >
                        <span className="min-w-0 truncate text-[11.5px] font-semibold text-[var(--dim)]">
                          {leagueLabel(g.league)}
                          {country && (
                            <span className="font-normal"> · {country}</span>
                          )}
                          {searching && (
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
                            const unavailable = unavailableCount(m);
                            const finished = isFinishedMatch(m, now);
                            const favorite = isFavoriteMatch(m);
                            const homeName = displayTeamName(m.homeTeam);
                            const awayName = displayTeamName(m.awayTeam);
                            return (
                              <li
                                key={m.id}
                                className="flex items-center border-b border-[var(--border-soft)]"
                              >
                                <button
                                  type="button"
                                  onClick={() => openMatch(m.id)}
                                  aria-label={`Ver médias de ${homeName} x ${awayName}, às ${m.kickoff}${finished ? ", encerrado" : ""}${unavailable > 0 ? `, ${unavailable} ${unavailable === 1 ? "indisponível" : "indisponíveis"}` : ""}`}
                                  className={`flex min-w-0 flex-1 items-center gap-2.5 px-0.5 py-2.5 text-left text-[13px] active:bg-[var(--accent-soft)] ${FOCUS_RING}`}
                                >
                                  <span className="min-w-0 flex-1 truncate">
                                    <span className={isFavoriteTeam(m.homeTeam) ? "font-semibold" : ""}>
                                      {homeName}
                                    </span>{" "}
                                    <span className="text-[var(--dim)]">×</span>{" "}
                                    <span className={isFavoriteTeam(m.awayTeam) ? "font-semibold" : ""}>
                                      {awayName}
                                    </span>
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
                                      {unavailable === 1 ? "indisponível" : "indisponíveis"}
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
                                  aria-label={`${favorite ? "Remover dos favoritos" : "Favoritar"} ${homeName} x ${awayName}`}
                                  onClick={() => toggleFavorite(m)}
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
                {dayMatches.length === 0 && (
                  <div className="py-6 text-center">
                    {favOnly && !searching ? (
                      <>
                        <p className="text-[13px] font-medium">Nenhum favorito neste dia</p>
                        <p className="pt-1 text-[13px] text-[var(--dim)]">
                          Toque na estrela de um jogo para ele aparecer aqui.
                        </p>
                      </>
                    ) : (
                      <p className="text-[13px] text-[var(--dim)]">
                        {searching
                          ? `Nenhum jogo com “${search.trim()}”. Confira a grafia ou limpe a busca.`
                          : "Nenhum jogo neste dia."}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </>
  );
}

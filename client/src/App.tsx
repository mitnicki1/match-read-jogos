import { nowInSaoPaulo } from "./../../server/src/shared";
import { type AnyBestCard, footballBestCards, matchStarted, nbaBestCards } from "./algorithms/best";
import { type Match, type StatKey } from "./algorithms/football";
import { type NbaBestMarketKey, type NbaMatch } from "./algorithms/nba";
import { api } from "./api";
import { TicketPanel } from "./bilhete/TicketPanel";
import { type TicketPick, makeNbaTicketPick, makeTicketPick, resolveTicketPick } from "./bilhete/bilhete";
import { useBilhete } from "./bilhete/useBilhete";
import { CopyToast } from "./compartilhados/sequencia-e-selos";
import { FAVORITES_KEY, NBA_FAVORITES_KEY, SPORT_KEY, THEME_KEY, type Theme, initialSport, initialTheme } from "./compartilhados/tema-e-esporte";
import { MatchDetail } from "./jogo-futebol/MatchDetail";
import { NbaMatchDetail } from "./jogo-nba/NbaMatchDetail";
import { ListaFutebol } from "./lista/ListaFutebol";
import { ListaNba } from "./lista/ListaNba";
import { type Sport, dedupeMatches, displayTeamName, isFavoriteTeam, kickoffLabel, leagueLabel, matchIdFromUrl, sportFromUrl, teamKey, todaySaoPaulo, writeMatchUrl } from "./utilidades/texto-e-datas";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";

export function App() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["matches"],
    queryFn: () => api.listMatches({}),
    // Poll only while nothing is on screen and a pull is running, so the
    // matches appear on their own as soon as the background task saves
    // them. A pull that outlives its 5-minute running window reads as
    // "late" while its saves still land (the task saves match by match),
    // so polling continues while late too. When matches are already
    // showing, no requests are made.
    refetchInterval: (q) =>
      q.state.data &&
      q.state.data.matches.length === 0 &&
      (q.state.data.status.running || q.state.data.status.late)
        ? 5000
        : false,
  });
  const [sport, setSport] = useState<Sport>(initialSport);
  // Aba Melhores ao lado de Jogos (pedido do usuário, 2026-12-18):
  // segue o seletor de esporte e o menu por dia da lista; trocar de
  // esporte mantém a aba, e entrar em Melhores limpa a busca (a aba
  // é sempre do dia selecionado, sem busca atravessando dias).
  const [tab, setTab] = useState<"jogos" | "melhores">("jogos");
  useEffect(() => {
    try {
      window.localStorage.setItem(SPORT_KEY, sport);
    } catch {
      // The toggle still works for this session without storage.
    }
  }, [sport]);
  const {
    ticket,
    setTicket,
    ticketOpen,
    setTicketOpen,
    toggleTicketPick,
    ticketIds,
  } = useBilhete();

  // NBA collection (user request, 2026-12-17: pull every available
  // game and every player's averages): opening the NBA list starts
  // the ESPN pull by itself when only the example game is showing
  // or the saved games are stale (>2h) — the server skips a fresh
  // pull, games save day by day and the list polls while it runs,
  // so real games replace the example on their own. No button.
  const nbaRefresh = useMutation({
    mutationFn: () => api.refreshNbaMatches({}),
    onError: () => {},
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["nba-matches"] }),
  });
  const nbaQuery = useQuery({
    queryKey: ["nba-matches"],
    queryFn: () => api.listNbaMatches({}),
    // Com perna da NBA no bilhete, os jogos dela são lidos mesmo
    // no futebol, para o bilhete conferir situação e x/10.
    enabled: sport === "nba" || ticket.some((pick) => pick.sport === "nba"),
    refetchInterval: () => (nbaRefresh.isPending ? 5000 : false),
  });
  const startNbaPull = nbaRefresh.mutate;
  const nbaPullStartedFor = useRef<string | null>(null);
  useEffect(() => {
    if (sport !== "nba") return;
    const data = nbaQuery.data;
    if (!data) return;
    const real = data.matches.filter((m) => !m.example);
    const newest = real.reduce(
      (max, m) =>
        Math.max(max, m.updatedAt ? new Date(m.updatedAt).getTime() : 0),
      0,
    );
    const stale = real.length === 0 || Date.now() - newest > 2 * 60 * 60 * 1000;
    if (!stale) return;
    const stamp = real.length === 0 ? "example" : String(newest);
    if (nbaPullStartedFor.current === stamp) return;
    nbaPullStartedFor.current = stamp;
    startNbaPull();
  }, [sport, nbaQuery.data, startNbaPull]);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["matches"] });
  // No search button: when the page opens with no matches stored, the
  // StatsHub pull starts by itself and the list fills in when the results
  // are ready. If matches are already showing, nothing is requested.
  const autoRefresh = useMutation({
    mutationFn: () => api.refreshMatches({}),
    onError: () => {},
    onSettled: invalidate,
  });
  const startPull = autoRefresh.mutate;
  const pullStarted = useRef(false);
  useEffect(() => {
    if (sport !== "futebol") return;
    if (pullStarted.current) return;
    if (!query.data) return;
    if (query.data.matches.length > 0) return;
    if (query.data.status.running) return;
    pullStarted.current = true;
    startPull();
  }, [sport, query.data, startPull]);

  const rawMatches = useMemo(() => query.data?.matches ?? [], [query.data]);
  // The list the user sees: duplicates of the same fixture (same source
  // URL, variant club names) collapse into one card.
  const matches = useMemo(() => dedupeMatches(rawMatches), [rawMatches]);
  // Day menu (like StatsHub): one entry per day that has matches, in date
  // order; each day lists its own games below.
  const days = useMemo(() => [...new Set(matches.map((m) => m.date))], [matches]);

  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // The toggle still works for this session without storage.
    }
  }, [theme]);
  

  const [day, setDay] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // Starred matches (Favoritos): a match with a favorite team starts
  // starred; tapping the star records the opposite choice on the
  // device, keyed by date + teams so it survives new pulls.
  const [favOverrides, setFavOverrides] = useState<Record<string, boolean>>(
    () => {
      try {
        const raw = window.localStorage.getItem(FAVORITES_KEY);
        return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
      } catch {
        return {};
      }
    },
  );
  const favKey = (m: Match) =>
    `${m.date}|${teamKey(m.homeTeam)}|${teamKey(m.awayTeam)}`;
  const isFavoriteMatch = (m: Match): boolean =>
    favOverrides[favKey(m)] ??
    (isFavoriteTeam(m.homeTeam) || isFavoriteTeam(m.awayTeam));
  const toggleFavorite = (m: Match) => {
    setFavOverrides((prev) => {
      const next = { ...prev, [favKey(m)]: !isFavoriteMatch(m) };
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // Keep the in-session choice even without storage.
      }
      return next;
    });
  };
  // NBA list in the football pattern (user request, 2026-12-17:
  // "O padrão que há no futebol, você vai colocar na NBA, os dias,
  // os jogos, etc"): same day strip, Todos/Favoritos, search,
  // collapsible group, star and themes — with its own day/search/
  // favorites state so switching sports never mixes the two lists.
  // No NBA team starts starred (none was named a favorite); the
  // star choice is kept on the device, keyed by date + teams.
  const [nbaDay, setNbaDay] = useState<string | null>(null);
  const [nbaSearch, setNbaSearch] = useState("");
  const [nbaSearchOpen, setNbaSearchOpen] = useState(false);
  const [nbaFavOnly, setNbaFavOnly] = useState(false);
  const [nbaCollapsed, setNbaCollapsed] = useState<Set<string>>(new Set());
  const [nbaFavOverrides, setNbaFavOverrides] = useState<
    Record<string, boolean>
  >(() => {
    try {
      const raw = window.localStorage.getItem(NBA_FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const nbaFavKey = (m: NbaMatch) =>
    `${m.date}|${teamKey(m.homeTeam)}|${teamKey(m.awayTeam)}`;
  const isFavoriteNbaMatch = (m: NbaMatch): boolean =>
    nbaFavOverrides[nbaFavKey(m)] ?? false;
  const toggleNbaFavorite = (m: NbaMatch) => {
    setNbaFavOverrides((prev) => {
      const next = { ...prev, [nbaFavKey(m)]: !isFavoriteNbaMatch(m) };
      try {
        window.localStorage.setItem(NBA_FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // Keep the in-session choice even without storage.
      }
      return next;
    });
  };
  // Filtros das Melhores da NBA (ordem do usuário, 2026-12-18):
  // mercado e jogo (o confronto inteiro, ex. Nets × Magic — não
  // time isolado), seleção única em cada um, combinando (E). Só
  // ocultam/mostram cards já gerados — algoritmo, ranking, linhas
  // e lados não mudam. O estado vive aqui para trocar de esporte
  // ou de aba e voltar restaurando a seleção; o futebol não usa.
  const [nbaBestMarket, setNbaBestMarket] = useState<
    NbaBestMarketKey | "todos"
  >("todos");
  const [nbaBestGame, setNbaBestGame] = useState<number | null>(null);
  const changeTab = (next: "jogos" | "melhores") => {
    setTab(next);
    if (next === "melhores") {
      setSearch("");
      setSearchOpen(false);
      setNbaSearch("");
      setNbaSearchOpen(false);
    }
  };
  const [selectedId, setSelectedId] = useState<number | null>(() =>
    initialSport() === "futebol" ? matchIdFromUrl() : null,
  );
  const [nbaSelectedId, setNbaSelectedId] = useState<number | null>(() =>
    initialSport() === "nba" ? matchIdFromUrl() : null,
  );
  // The chosen statistic lives here, not inside the match page, so it is
  // remembered when switching teams and when going back to the list and
  // opening another match (UX review, 2026-12-10).
  const [statKey, setStatKey] = useState<StatKey>("shots");
  const openMatch = (id: number) => {
    setSelectedId(id);
    writeMatchUrl(id, "futebol");
  };
  const closeMatch = () => {
    setSelectedId(null);
    writeMatchUrl(null, "futebol");
  };
  const openNbaMatch = (id: number) => {
    setNbaSelectedId(id);
    writeMatchUrl(id, "nba");
  };
  const closeNbaMatch = () => {
    setNbaSelectedId(null);
    writeMatchUrl(null, "nba");
  };
  const changeSport = (next: Sport) => {
    setSport(next);
    setSelectedId(null);
    setNbaSelectedId(null);
    writeMatchUrl(null, next);
  };
  // Abas Futebol | NBA dentro das Melhores (ordem do usuário,
  // 2026-12-22): troca o esporte mantendo a aba Melhores aberta
  // e limpa as buscas, como entrar nas Melhores já fazia; dia e
  // filtros de cada esporte ficam como estavam.
  const changeBestSport = (next: Sport) => {
    setSearch("");
    setSearchOpen(false);
    setNbaSearch("");
    setNbaSearchOpen(false);
    changeSport(next);
  };
  // Abrir o jogo de uma perna do bilhete troca de esporte junto,
  // quando a perna é do outro lado.
  const openTicketMatch = (id: number) => {
    setTicketOpen(false);
    setSport("futebol");
    setTab("jogos");
    setNbaSelectedId(null);
    setSelectedId(id);
    writeMatchUrl(id, "futebol");
  };
  const openTicketNbaMatch = (id: number) => {
    setTicketOpen(false);
    setSport("nba");
    setTab("jogos");
    setSelectedId(null);
    setNbaSelectedId(id);
    writeMatchUrl(id, "nba");
  };

  // Browser chrome color: the lists follow the Claro/Escuro theme;
  // the NBA game page stays the prototype's dark (#0f1113).
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    meta.setAttribute(
      "content",
      sport === "nba" && nbaSelectedId !== null
        ? "#0f1113"
        : theme === "dark"
          ? "#17181b"
          : "#ffffff",
    );
  }, [sport, nbaSelectedId, theme]);

  // Browser back/forward moves between the list and an open match,
  // in whichever sport the URL names.
  useEffect(() => {
    const onPop = () => {
      const urlSport = sportFromUrl() ?? "futebol";
      setSport(urlSport);
      setSelectedId(urlSport === "futebol" ? matchIdFromUrl() : null);
      setNbaSelectedId(urlSport === "nba" ? matchIdFromUrl() : null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Minute tick: re-render so a match gains its "Encerrado" mark as time
  // passes, and when the day rolls over (00h America/Sao_Paulo) refetch
  // so yesterday's matches leave the list even with the page left open
  // (user request, 2026-12-13).
  const [, setMinuteTick] = useState(0);
  const dayRef = useRef(todaySaoPaulo());
  useEffect(() => {
    const timer = setInterval(() => {
      setMinuteTick((t) => t + 1);
      const today = todaySaoPaulo();
      if (today !== dayRef.current) {
        dayRef.current = today;
        queryClient.invalidateQueries({ queryKey: ["matches"] });
        queryClient.invalidateQueries({ queryKey: ["nba-matches"] });
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [queryClient]);
  const now = nowInSaoPaulo();

  // Keep the day selection valid as data loads or refreshes: default to
  // the first day that has matches.
  useEffect(() => {
    if (day === null && days.length > 0) setDay(days[0] ?? null);
    if (day !== null && !days.includes(day)) setDay(days[0] ?? null);
  }, [day, days]);

  // Com seleção no bilhete, os jogos são relidos a cada minuto:
  // quando a conferência da escalação oficial (~1h antes do jogo)
  // marca banco/indisponível num jogador selecionado, o bilhete
  // sinaliza sozinho, sem recarregar a página.
  useEffect(() => {
    if (ticket.length === 0) return;
    const timer = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ["matches"] });
      if (ticket.some((pick) => pick.sport === "nba"))
        queryClient.invalidateQueries({ queryKey: ["nba-matches"] });
    }, 60_000);
    return () => clearInterval(timer);
  }, [ticket, queryClient]);

  const searching = search.trim().length > 0;
  const dayMatches = useMemo(() => {
    const base = searching
      ? matches.filter((m) => {
          const q = teamKey(search);
          return (
            teamKey(m.homeTeam).includes(q) ||
            teamKey(m.awayTeam).includes(q) ||
            teamKey(displayTeamName(m.homeTeam)).includes(q) ||
            teamKey(displayTeamName(m.awayTeam)).includes(q) ||
            teamKey(leagueLabel(m.league)).includes(q)
          );
        })
      : matches.filter((m) => m.date === day);
    return favOnly ? base.filter((m) => isFavoriteMatch(m)) : base;
    // isFavoriteMatch reads favOverrides, listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, day, search, searching, favOnly, favOverrides]);
  // The selected day's games, grouped by league in the order the leagues
  // first appear (matches arrive ordered by date, kickoff, id). While
  // searching across days, the heading carries the day too, so a result
  // never reads as if it were played on the selected day.
  const dayGroups = useMemo(() => {
    const groups: { key: string; league: string; date: string; games: Match[] }[] = [];
    for (const m of dayMatches) {
      const key = searching ? `${m.date}|${m.league}` : m.league;
      const g = groups.find((x) => x.key === key);
      if (g) g.games.push(m);
      else groups.push({ key, league: m.league, date: m.date, games: [m] });
    }
    return groups;
  }, [dayMatches, searching]);
  const selected = matches.find((m) => m.id === selectedId) ?? null;
  const nbaMatches = nbaQuery.data?.matches ?? [];
  const nbaSelected = nbaMatches.find((m) => m.id === nbaSelectedId) ?? null;
  const nbaDays = useMemo(
    () => [...new Set(nbaMatches.map((m) => m.date))],
    [nbaMatches],
  );
  useEffect(() => {
    if (nbaDay === null && nbaDays.length > 0) setNbaDay(nbaDays[0] ?? null);
    if (nbaDay !== null && !nbaDays.includes(nbaDay))
      setNbaDay(nbaDays[0] ?? null);
  }, [nbaDay, nbaDays]);
  const nbaSearching = nbaSearch.trim().length > 0;
  const nbaDayMatches = useMemo(() => {
    const base = nbaSearching
      ? nbaMatches.filter((m) => {
          const q = teamKey(nbaSearch);
          return (
            teamKey(m.homeTeam).includes(q) ||
            teamKey(m.awayTeam).includes(q) ||
            teamKey("NBA").includes(q)
          );
        })
      : nbaMatches.filter((m) => m.date === nbaDay);
    return nbaFavOnly ? base.filter((m) => isFavoriteNbaMatch(m)) : base;
    // isFavoriteNbaMatch reads nbaFavOverrides, listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nbaMatches, nbaDay, nbaSearch, nbaSearching, nbaFavOnly, nbaFavOverrides]);
  const nbaGroups = useMemo(() => {
    const groups: { key: string; date: string; games: NbaMatch[] }[] = [];
    for (const m of nbaDayMatches) {
      const key = nbaSearching ? m.date : "nba";
      const g = groups.find((x) => x.key === key);
      if (g) g.games.push(m);
      else groups.push({ key, date: m.date, games: [m] });
    }
    return groups;
  }, [nbaDayMatches, nbaSearching]);
  const nbaHasExample = nbaMatches.some((m) => m.example);
  // True while the automatic pull is in flight — including past its
  // running window ("late"), while its per-match saves can still land;
  // drives the loading message (never a failure message).
  const fetching =
    autoRefresh.isPending ||
    (query.data?.status.running ?? false) ||
    (query.data?.status.late ?? false);

  // Aba Melhores (2026-12-18): cards do dia selecionado, só jogos
  // que ainda não começaram, calculados dos jogos salvos pelo
  // algoritmo de cada esporte (best.ts). Recalcula a cada minuto
  // junto do tick, então jogo que começa sai da aba sozinho e
  // banco/dúvida da escalação oficial tira o jogador sem recarregar.
  const bestCards: AnyBestCard[] = useMemo(() => {
    if (tab !== "melhores") return [];
    return sport === "nba"
      ? nbaBestCards(nbaMatches, nbaDay, now)
      : footballBestCards(matches, day, now);
    // now muda a cada minuto (tick acima); date/minutes bastam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, sport, matches, day, nbaMatches, nbaDay, now.date, now.minutes]);
  const bestEmptyText = (() => {
    const dayGames =
      sport === "nba"
        ? nbaMatches.filter((m) => m.date === nbaDay)
        : matches.filter((m) => m.date === day);
    if (dayGames.length === 0) return "Nenhum jogo neste dia.";
    if (dayGames.every((m) => matchStarted(m.date, m.kickoff, now)))
      return "Os jogos deste dia já começaram.";
    return "Nenhuma média forte nos jogos que ainda vão começar.";
  })();
  // Jogos do filtro: só os confrontos que têm card nas Melhores da
  // NBA do dia selecionado, derivados dos cards gerados (sem
  // inventar jogo), na ordem do horário para achar o jogo da hora.
  // Filtrar pelo jogo mostra os cards dos dois times dele.
  const nbaBestGames = useMemo(() => {
    if (sport !== "nba" || tab !== "melhores") return [];
    const byId = new Map<number, { id: number; label: string; kickoff: string }>();
    for (const card of bestCards) {
      if (!byId.has(card.match.id)) {
        byId.set(card.match.id, {
          id: card.match.id,
          label: `${card.homeTeam} × ${card.awayTeam}`,
          kickoff: card.kickoff,
        });
      }
    }
    return [...byId.values()].sort(
      (a, b) =>
        kickoffLabel(a.kickoff).localeCompare(kickoffLabel(b.kickoff)) ||
        a.label.localeCompare(b.label, "pt-BR"),
    );
  }, [sport, tab, bestCards]);
  // Trocar de dia mantém o mercado e limpa o jogo se ele não tiver
  // card no novo dia (vale também se o jogo começar e os cards
  // saírem). Fora das Melhores da NBA nada é limpo: voltar restaura.
  const nbaBestGamesKey = nbaBestGames.map((game) => game.id).join("|");
  useEffect(() => {
    if (sport !== "nba" || tab !== "melhores") return;
    if (!nbaQuery.data || nbaDay === null || nbaBestGame === null) return;
    if (!nbaBestGamesKey.split("|").includes(String(nbaBestGame)))
      setNbaBestGame(null);
  }, [sport, tab, nbaQuery.data, nbaDay, nbaBestGame, nbaBestGamesKey]);
  const nbaBestFilterActive =
    nbaBestMarket !== "todos" || nbaBestGame !== null;
  const visibleBestCards =
    sport === "nba"
      ? bestCards.filter(
          (card) =>
            (nbaBestMarket === "todos" || card.stat === nbaBestMarket) &&
            (nbaBestGame === null || card.match.id === nbaBestGame),
        )
      : bestCards;
  const clearNbaBestFilters = () => {
    setNbaBestMarket("todos");
    setNbaBestGame(null);
  };
  // Perna do bilhete a partir do card: mercado, lado e linha do
  // card, pelo mesmo caminho da página do jogo.
  const bestTicketPick = (card: AnyBestCard): TicketPick =>
    card.sport === "nba"
      ? makeNbaTicketPick(
          card.match,
          card.team,
          card.teamName,
          card.stat,
          card.statLabel,
          card.side,
          card.line,
          {
            name: card.playerName,
            position: card.position,
            sequence: card.sequence,
          },
        )
      : makeTicketPick(
          card.match,
          card.team,
          displayTeamName(card.teamName),
          card.stat,
          card.statLabel,
          card.player,
        );

  // Alertas de escalação na seleção, para o botão Bilhete do topo
  // sinalizar sem precisar abrir o painel.
  const ticketAlerts = ticket.filter(
    (pick) =>
      resolveTicketPick(
        pick,
        matches,
        !query.isPending,
        nbaMatches,
        !nbaQuery.isPending && nbaQuery.data !== undefined,
      ).alert !== null,
  ).length;
  // Painel do bilhete, nos dois esportes (NBA entrou em
  // 2026-12-18): a mesma seleção, com pernas de futebol e da NBA.
  // Só renderiza aberto, pelo clique no botão Bilhete do topo.
  const ticketPanel = ticketOpen ? (
    <TicketPanel
      picks={ticket}
      onClose={() => setTicketOpen(false)}
      matches={matches}
      loaded={!query.isPending}
      nbaMatches={nbaMatches}
      nbaLoaded={!nbaQuery.isPending && nbaQuery.data !== undefined}
      onRemove={(id) => setTicket((prev) => prev.filter((p) => p.id !== id))}
      onClearSport={(sport) =>
        setTicket((prev) =>
          prev.filter((p) => (p.sport ?? "futebol") !== sport),
        )
      }
      onLineChange={(id, line) =>
        setTicket((prev) =>
          prev.map((p) => (p.id === id ? { ...p, line } : p)),
        )
      }
      onOpenMatch={openTicketMatch}
      onOpenNbaMatch={openTicketNbaMatch}
    />
  ) : null;

  // Parte NBA (pedidos do usuário, 2026-12-17): a LISTA segue o
  // padrão do futebol — mesmos temas Claro/Escuro, título, menu por
  // dia, Todos/Favoritos, busca, grupo recolhível, estrela e linhas
  // compactas ("O padrão que há no futebol, você vai colocar na
  // NBA, os dias, os jogos, etc") — e a PÁGINA DO JOGO continua
  // 100% fiel ao protótipo NBA Linha 6 (escuro, Archivo/JetBrains
  // Mono, pauta numerada). O futebol abaixo não muda.
  if (sport === "nba" && nbaSelected) {
    return (
      <div className="nba6">
        <SafeAreaTopScrim backgroundColor="#0f1113" />
        <CopyToast />
        <div className="nba6-wrap">
          <NbaMatchDetail
            key={nbaSelected.id}
            match={nbaSelected}
            onBack={closeNbaMatch}
            ticketIds={ticketIds}
            onToggleTicket={toggleTicketPick}
            ticketCount={ticket.length}
            ticketAlerts={ticketAlerts}
            onOpenTicket={() => setTicketOpen(true)}
          />
        </div>
        {/* Na página escura do protótipo, o bilhete usa os tokens
            escuros mesmo com o tema claro escolhido na lista. */}
        <div
          style={
            {
              "--surface": "#16181b",
              "--surface-alt": "#1b1e22",
              "--text": "#eceef0",
              "--dim": "#9aa0a8",
              "--border": "#31353c",
              "--border-soft": "#26292e",
              "--accent": "#e6b83a",
              "--accent-soft": "rgba(230, 184, 58, 0.08)",
              "--on-accent": "#17181b",
              "--green-text": "#3ecf6e",
              "--red": "#e05a4e",
              "--red-text": "#e05a4e",
              "--orange": "#e6b83a",
              "--orange-text": "#e6b83a",
              "--bench": "#ff7a1a",
              "--bench-soft": "rgba(255, 122, 26, 0.12)",
              "--on-bench": "#1c0d00",
            } as CSSProperties
          }
        >
          {ticketPanel}
        </div>
      </div>
    );
  }

  if (sport === "nba") {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <CopyToast />
        <main className="mx-auto min-h-screen w-full max-w-[760px] bg-[var(--bg)] px-[14px] pt-[10px] pb-10">
          <ListaNba
            sport={sport}
            changeSport={changeSport}
            changeBestSport={changeBestSport}
            theme={theme}
            setTheme={setTheme}
            ticket={ticket}
            ticketAlerts={ticketAlerts}
            setTicketOpen={setTicketOpen}
            nbaMatches={nbaMatches}
            nbaSearching={nbaSearching}
            nbaDay={nbaDay}
            nbaDays={nbaDays}
            setNbaDay={setNbaDay}
            tab={tab}
            changeTab={changeTab}
            nbaRefresh={nbaRefresh}
            nbaQuery={nbaQuery}
            nbaHasExample={nbaHasExample}
            nbaBestMarket={nbaBestMarket}
            setNbaBestMarket={setNbaBestMarket}
            nbaBestGames={nbaBestGames}
            nbaBestGame={nbaBestGame}
            setNbaBestGame={setNbaBestGame}
            nbaBestFilterActive={nbaBestFilterActive}
            clearNbaBestFilters={clearNbaBestFilters}
            visibleBestCards={visibleBestCards}
            bestCards={bestCards}
            bestEmptyText={bestEmptyText}
            ticketIds={ticketIds}
            bestTicketPick={bestTicketPick}
            toggleTicketPick={toggleTicketPick}
            nbaFavOnly={nbaFavOnly}
            setNbaFavOnly={setNbaFavOnly}
            nbaSearchOpen={nbaSearchOpen}
            nbaSearch={nbaSearch}
            setNbaSearchOpen={setNbaSearchOpen}
            setNbaSearch={setNbaSearch}
            nbaDayMatches={nbaDayMatches}
            nbaGroups={nbaGroups}
            nbaCollapsed={nbaCollapsed}
            setNbaCollapsed={setNbaCollapsed}
            isFavoriteNbaMatch={isFavoriteNbaMatch}
            openNbaMatch={openNbaMatch}
            toggleNbaFavorite={toggleNbaFavorite}
            now={now}
          />
        </main>
        {ticketPanel}
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <CopyToast />
      <main className="mx-auto min-h-screen w-full max-w-[760px] bg-[var(--bg)] px-[14px] pt-[10px] pb-10">
        {selected ? (
          <MatchDetail
            key={selected.id}
            match={selected}
            statKey={statKey}
            onStatChange={setStatKey}
            onBack={closeMatch}
            ticketIds={ticketIds}
            onToggleTicket={toggleTicketPick}
            ticketCount={ticket.length}
            ticketAlerts={ticketAlerts}
            onOpenTicket={() => setTicketOpen(true)}
            theme={theme}
            onThemeChange={setTheme}
          />
        ) : (
          <ListaFutebol
            sport={sport}
            changeSport={changeSport}
            changeBestSport={changeBestSport}
            theme={theme}
            setTheme={setTheme}
            ticket={ticket}
            ticketAlerts={ticketAlerts}
            setTicketOpen={setTicketOpen}
            matches={matches}
            searching={searching}
            day={day}
            days={days}
            setDay={setDay}
            tab={tab}
            changeTab={changeTab}
            fetching={fetching}
            query={query}
            bestCards={bestCards}
            bestEmptyText={bestEmptyText}
            ticketIds={ticketIds}
            bestTicketPick={bestTicketPick}
            toggleTicketPick={toggleTicketPick}
            favOnly={favOnly}
            setFavOnly={setFavOnly}
            searchOpen={searchOpen}
            search={search}
            setSearchOpen={setSearchOpen}
            setSearch={setSearch}
            dayMatches={dayMatches}
            dayGroups={dayGroups}
            collapsed={collapsed}
            setCollapsed={setCollapsed}
            isFavoriteMatch={isFavoriteMatch}
            openMatch={openMatch}
            toggleFavorite={toggleFavorite}
            now={now}
          />
        )}
      </main>
      {ticketPanel}
    </div>
  );
}

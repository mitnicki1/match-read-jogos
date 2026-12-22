import { nameKey } from "../../../server/src/shared";
import { exceedsMaxZeros, fmt1, isAllZeroSequence } from "../algorithms/core";
import { NBA_MARKETS, type NbaMarketKey, type NbaMatch, type NbaSide, nbaRankedPlayers, nbaSideAvailable, nbaSidesForMarket, nbaStatsOf, nbaUnavailablePlayers } from "../algorithms/nba";
import { type TicketPick, makeNbaTicketPick, nbaTicketPickId } from "../bilhete/bilhete";
import { dayStripLabel, kickoffLabel } from "../utilidades/texto-e-datas";
import { useEffect, useState } from "react";

// ---------------------------------------------------------------------
// NBA — protótipo aprovado "NBA Linha 6", 100% fiel (user request,
// 2026-12-17: "Eu quero que seja 100% leal ao protótipo... sem
// elementos layout passado na parte NBA, mesma tipografia tamanhos
// espaçamentos cores pauta numerada filtros linha cards").
// A página do jogo reproduz o protótipo elemento a elemento, na
// mesma ordem: cabeçalho do jogo (times + pontos por jogo), filtros
// de mercado com o nome completo, barra da linha ("Mais de" +
// -/valor/+), atalhos, Casa/Visitante (abre no da casa), dica de
// ordenação, indisponível em card tracejado com seta ↳ para o
// provável substituto, pauta numerada 01, 02... que reordena por
// quantas vezes o jogador bateu a linha nos últimos 10 jogos
// (acertos em verde, x/10 e média à direita) e rodapé. Tipografia,
// tamanhos, espaçamentos e cores são os do protótipo (CSS .nba6 em
// theme.css): Archivo leve, números em JetBrains Mono, fundo
// #0f1113, âmbar #e6b83a — a página do jogo é sempre escura,
// sem o tema Claro/Escuro. Fora do protótipo só o necessário para
// o app real: a volta "‹ Jogos" com data/hora (o protótipo é tela
// única). A LISTA de jogos, por pedido posterior do usuário
// (2026-12-17: "O padrão que há no futebol, você vai colocar na
// NBA, os dias, os jogos, etc"), segue o padrão do futebol —
// temas, menu por dia, Todos/Favoritos, busca, grupo recolhível e
// estrela — e fica no ramo da lista em App, acima. Até a primeira
// coleta real salvar, o jogo de exemplo do protótipo aparece
// rotulado "dados de exemplo".
//
// Menos de (Under) e bilhete (pedido do usuário, 2026-12-18):
// seletor Mais de/Menos de entre os mercados e a barra da linha —
// menos em Assistências/Rebotes, que na página do jogo só têm
// Mais de (ordem do usuário, 2026-12-18; nas Melhores o Menos de
// deles voltou em 2026-12-19, sem mexer nesta página; o seletor
// mostra só Mais de e trocar para eles em Menos de volta para
// Mais de),
// nos mesmos tokens do protótipo. Os dois lados leem a mesma
// sequência salva de cada jogador nos 7 mercados — no Menos de, a
// célula acende e o x/10 conta quantas vezes ele ficou abaixo da
// linha, e a pauta reordena com a elegibilidade interna de
// participação (correção de 2026-12-18, em algorithms/nba.ts:
// demérito limitado para quem não tem participação, média logo
// abaixo da linha desempatando). Completamente zerado no mercado
// não aparece (ordem do usuário, 2026-12-18): some da pauta e do
// card de indisponível/substituto, nos dois lados, sem apagar o
// dado salvo — indisponível zerado com substituto que tem número
// deixa o card só com o substituto.
// Cada jogador da pauta (e o provável substituto) tem "+ Bilhete"
// no mercado/lado/linha abertos; a perna entra no bilhete,
// junto das do futebol, respeitando o lado.

export function NbaSeqCells({
  seq,
  line,
  side,
}: {
  seq: number[];
  line: number;
  side: NbaSide;
}) {
  return (
    <span className="nba6-seq" aria-hidden="true">
      {seq.map((v, i) => (
        <span
          key={i}
          className={`nba6-cell${(side === "under" ? v < line : v > line) ? " hit" : ""}`}
        >
          {v}
        </span>
      ))}
    </span>
  );
}

export function NbaScore({
  seq,
  line,
  side,
}: {
  seq: number[];
  line: number;
  side: NbaSide;
}) {
  const { hits, avg } = nbaStatsOf(seq, line, side);
  // Cores do protótipo: 7+ verde, 5-6 âmbar, abaixo vermelho (na
  // sequência de 10; a proporção cobre sequências mais curtas).
  const ratio = seq.length > 0 ? hits / seq.length : 0;
  const cls = ratio >= 0.7 ? "hi" : ratio >= 0.5 ? "mid" : "lo";
  return (
    <span className="nba6-score">
      <span className={`nba6-x10 ${cls}`}>
        {hits}
        <small>/{seq.length}</small>
      </span>
      <span className="nba6-avg">
        {fmt1(avg)} <small>média</small>
      </span>
    </span>
  );
}

export const NBA_REASON_TAG: Record<string, { label: string; cls: string }> = {
  lesionado: { label: "LESIONADO", cls: "" },
  suspenso: { label: "SUSPENSO", cls: "" },
  duvida: { label: "DÚVIDA", cls: " amber" },
  banco: { label: "BANCO", cls: " bench" },
};

export function NbaMatchDetail({
  match,
  onBack,
  ticketIds,
  onToggleTicket,
  ticketCount,
  ticketAlerts,
  onOpenTicket,
}: {
  match: NbaMatch;
  onBack: () => void;
  ticketIds: Set<string>;
  onToggleTicket: (pick: TicketPick) => void;
  // Botão Bilhete no topo da página (2026-12-18): o painel só
  // abre pelo clique; contagem e alerta vêm da seleção salva.
  ticketCount: number;
  ticketAlerts: number;
  onOpenTicket: () => void;
}) {
  // Abre predefinido no time da casa, em Pontos e no Mais de, como
  // no protótipo; o Menos de (2026-12-18) é o outro lado da mesma
  // linha, lendo a mesma sequência salva.
  const [teamSide, setTeamSide] = useState<"home" | "away">("home");
  const [marketKey, setMarketKey] = useState<NbaMarketKey>("points");
  const [side, setSide] = useState<NbaSide>("over");
  const [line, setLine] = useState<number>(NBA_MARKETS[0]?.line ?? 24.5);

  useEffect(() => {
    window.scrollTo(0, 0);
    setTeamSide("home");
    setMarketKey("points");
    setSide("over");
    setLine(NBA_MARKETS[0]?.line ?? 24.5);
  }, [match.id]);

  const market = NBA_MARKETS.find((m) => m.key === marketKey) ?? NBA_MARKETS[0];
  const team = match[teamSide];
  const teamName = teamSide === "home" ? match.homeTeam : match.awayTeam;
  // Assistências/Rebotes só têm Mais de nesta página (2026-12-18;
  // nas Melhores o Menos de voltou em 2026-12-19): o seletor
  // não oferece Menos de neles e trocar para eles estando em
  // Menos de volta para Mais de (no clique do mercado, abaixo;
  // aqui o lado efetivo garante a pauta/bilhete no Mais de).
  const availableSides = nbaSidesForMarket(marketKey);
  const effectiveSide: NbaSide = nbaSideAvailable(marketKey, side)
    ? side
    : "over";
  const sideLabel = effectiveSide === "under" ? "Menos de" : "Mais de";
  const unavailable = nbaUnavailablePlayers(team.players, marketKey);
  const rankedAll = nbaRankedPlayers(
    team.players,
    marketKey,
    line,
    effectiveSide,
  );
  // Mesmo sistema das Melhores (2026-12-18): os 5 primeiros são
  // os 5 melhores do time neste mercado/lado/linha. O provável
  // substituto do indisponível é candidato próprio: entre os 5,
  // aparece uma vez só, na pauta; fora dos 5, sai da pauta e
  // continua na sub-linha do card do indisponível, sem duplicar.
  const ranked = rankedAll.filter((r, i) => !r.substituteOnly || i < 5);
  const rankedNames = new Set(
    ranked.map((r) => nameKey(r.p.name)),
  );
  // + Bilhete no jogador, no mercado/lado/linha abertos. Banco
  // visível só pela exceção dos 4+ zeros não oferece "+ Bilhete"
  // novo (2026-12-18, como no futebol); quem já estava
  // selecionado mantém o botão para tirar, sem apagar a seleção.
  const ticketButton = (player: {
    name: string;
    position?: string | null;
    sequence: number[];
    benchZerosException?: boolean;
  }) => {
    const id = nbaTicketPickId(
      match,
      teamSide,
      player.name,
      marketKey,
      effectiveSide,
    );
    const selected = ticketIds.has(id);
    if (player.benchZerosException && !selected) return null;
    return (
      <button
        type="button"
        className={`nba6-ticket${selected ? " on" : ""}`}
        aria-pressed={selected}
        aria-label={
          selected
            ? `Tirar ${player.name} do bilhete, ${sideLabel.toLowerCase()} ${fmt1(line)} ${market?.label.toLowerCase()}`
            : `Adicionar ${player.name} ao bilhete, ${sideLabel.toLowerCase()} ${fmt1(line)} ${market?.label.toLowerCase()}`
        }
        onClick={() =>
          onToggleTicket(
            makeNbaTicketPick(
              match,
              teamSide,
              teamName,
              marketKey,
              market?.label ?? "",
              effectiveSide,
              line,
              {
                name: player.name,
                position: player.position ?? null,
                sequence: player.sequence,
              },
            ),
          )
        }
      >
        {selected ? "✓ No bilhete" : "+ Bilhete"}
      </button>
    );
  };
  const whenLabel = `${dayStripLabel(match.date)} · ${kickoffLabel(match.kickoff)}`;
  const homePpg = match.home.pointsPerGame;
  const awayPpg = match.away.pointsPerGame;

  return (
    <div>
      <div className="nba6-top">
        <button type="button" className="nba6-back" onClick={onBack}>
          <span aria-hidden="true">‹</span> Jogos
        </button>
        <span className="nba6-top-right">
          <span className="nba6-when">NBA · {whenLabel}</span>
          <button
            type="button"
            className="nba6-open-ticket"
            aria-haspopup="dialog"
            aria-label={`Bilhete, ${
              ticketCount === 0
                ? "nenhum jogador selecionado"
                : `${ticketCount} ${ticketCount === 1 ? "jogador selecionado" : "jogadores selecionados"}`
            }${ticketAlerts > 0 ? `, ${ticketAlerts} com alerta de escalação` : ""}. Abrir`}
            onClick={onOpenTicket}
          >
            Bilhete
            {ticketCount > 0 && (
              <span className="nba6-open-ticket-count" aria-hidden="true">
                {ticketCount}
              </span>
            )}
            {ticketAlerts > 0 && (
              <span className="nba6-open-ticket-alert" aria-hidden="true" />
            )}
          </button>
        </span>
      </div>

      <header className="nba6-game">
        <h2>
          {match.homeTeam} <span>x</span> {match.awayTeam}
        </h2>
        {(homePpg != null || awayPpg != null) && (
          <div className="nba6-ppg">
            <b>{homePpg != null ? fmt1(homePpg) : "—"}</b> ·{" "}
            <b>{awayPpg != null ? fmt1(awayPpg) : "—"}</b>
            <small>pontos por jogo</small>
          </div>
        )}
      </header>

      <nav className="nba6-markets" aria-label="Mercado">
        {NBA_MARKETS.map((m) => (
          <button
            key={m.key}
            type="button"
            className={`nba6-mk${m.key === marketKey ? " on" : ""}`}
            aria-pressed={m.key === marketKey}
            onClick={() => {
              setMarketKey(m.key);
              setLine(m.line);
              // Assistências/Rebotes não têm Menos de aqui (2026-12-18):
              // trocar para eles estando em Menos de volta para
              // Mais de.
              if (!nbaSideAvailable(m.key, side)) setSide("over");
            }}
          >
            {m.label}
          </button>
        ))}
      </nav>

      {/* Assistências/Rebotes só oferecem Mais de aqui (2026-12-18),
          em largura toda; os demais mercados, os dois lados. */}
      <div
        className="nba6-side"
        role="group"
        aria-label="Lado da linha"
        style={
          availableSides.length === 1
            ? { gridTemplateColumns: "1fr" }
            : undefined
        }
      >
        {availableSides.map((value) => {
          const label = value === "under" ? "Menos de" : "Mais de";
          return (
            <button
              key={value}
              type="button"
              className={effectiveSide === value ? "on" : ""}
              aria-pressed={effectiveSide === value}
              aria-label={`${label} ${fmt1(line)} ${market?.label.toLowerCase()}`}
              onClick={() => setSide(value)}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="nba6-linebar">
        <div className="nba6-lab">
          {sideLabel}
          <b>{market?.label}</b>
        </div>
        <div className="nba6-stepper">
          <button
            type="button"
            aria-label="Diminuir linha"
            onClick={() => setLine((v) => Math.max(0.5, v - 1))}
          >
            −
          </button>
          <div
            className="nba6-val"
            aria-live="polite"
            aria-label={`Linha ${fmt1(line)}`}
          >
            {fmt1(line)}
          </div>
          <button
            type="button"
            aria-label="Aumentar linha"
            onClick={() => setLine((v) => v + 1)}
          >
            +
          </button>
        </div>
      </div>
      <div className="nba6-quick" role="group" aria-label="Linhas rápidas">
        {(market?.quick ?? []).map((q) => (
          <button
            key={q}
            type="button"
            className={q === line ? "on" : ""}
            aria-pressed={q === line}
            aria-label={`Linha ${fmt1(q)}`}
            onClick={() => setLine(q)}
          >
            {fmt1(q)}
          </button>
        ))}
      </div>

      <div className="nba6-teams" role="group" aria-label="Time">
        <button
          type="button"
          className={teamSide === "home" ? "on" : ""}
          aria-pressed={teamSide === "home"}
          aria-label={`Ver ${match.homeTeam}, casa`}
          onClick={() => setTeamSide("home")}
        >
          <small>CASA</small>
          {match.homeTeam}
        </button>
        <button
          type="button"
          className={teamSide === "away" ? "on" : ""}
          aria-pressed={teamSide === "away"}
          aria-label={`Ver ${match.awayTeam}, visitante`}
          onClick={() => setTeamSide("away")}
        >
          <small>VISITANTE</small>
          {match.awayTeam}
        </button>
      </div>

      <div className="nba6-hint">
        <span>
          {effectiveSide === "under"
            ? "Melhores leituras de Menos de primeiro"
            : "Melhores leituras de Mais de primeiro"}
        </span>
        <b>
          {sideLabel.toLowerCase()} {fmt1(line)}
        </b>
      </div>

      {unavailable.map((p) => {
        const seq = p.stats[marketKey];
        const sub = p.substitute ?? null;
        const tag = NBA_REASON_TAG[p.unavailableReason ?? ""];
        // Completamente zerado não aparece neste mercado
        // (2026-12-18): a linha zerada some; o substituto com
        // número fica, sozinho no card quando é o caso. O
        // indisponível pinado é a exceção do corte de 3 zeros
        // (2026-12-18) e continua visível marcado; o substituto
        // não é exceção: com mais de 3 zeros ele sai da pauta e
        // não volta pela sub-linha deste card.
        const showStarter = !isAllZeroSequence(seq);
        const showSub =
          sub !== null &&
          !isAllZeroSequence(sub.stats[marketKey]) &&
          !exceedsMaxZeros(sub.stats[marketKey]) &&
          !rankedNames.has(nameKey(sub.name));
        if (!showStarter && !showSub) return null;
        return (
          <article
            key={p.name}
            className={`nba6-out${p.unavailableReason === "banco" ? " bench" : ""}`}
            aria-label={
              showStarter
                ? `${p.name}, ${tag?.label.toLowerCase() ?? "indisponível"}`
                : `${sub?.name}, provável substituto`
            }
          >
            {showStarter && (
              <div className="nba6-row">
                <div className="nba6-num" aria-hidden="true">
                  —
                </div>
                <div className="nba6-who">
                  <div className="nba6-name">
                    {p.name}
                    {p.position && <span>{p.position}</span>}
                    <span className={`nba6-tag${tag?.cls ?? ""}`}>
                      {tag?.label ?? "INDISPONÍVEL"}
                    </span>
                  </div>
                  <NbaSeqCells seq={seq} line={line} side={effectiveSide} />
                </div>
                <NbaScore seq={seq} line={line} side={effectiveSide} />
              </div>
            )}
            {sub && showSub && (
              <div
                className="nba6-sub"
                style={
                  showStarter
                    ? undefined
                    : { marginTop: 0, paddingTop: 0, borderTop: 0 }
                }
              >
                <div className="nba6-arrow" aria-hidden="true">
                  ↳
                </div>
                <div className="nba6-who">
                  <div className="nba6-name">
                    {sub.name}
                    <span>provável substituto</span>
                  </div>
                  <NbaSeqCells seq={sub.stats[marketKey]} line={line} side={effectiveSide} />
                  <div>
                    {ticketButton({
                      name: sub.name,
                      position: sub.position ?? null,
                      sequence: sub.stats[marketKey],
                    })}
                  </div>
                </div>
                <NbaScore seq={sub.stats[marketKey]} line={line} side={effectiveSide} />
              </div>
            )}
          </article>
        );
      })}

      <main className="nba6-list">
        {ranked.map((r, i) => {
          const seq = r.p.stats[marketKey];
          const tag = r.p.unavailableReason
            ? NBA_REASON_TAG[r.p.unavailableReason]
            : null;
          return (
            <article
              key={r.p.name}
              className={`nba6-row${r.hits <= 3 ? " dim" : ""}${r.p.unavailableReason === "banco" ? " bench" : ""}`}
              aria-label={`${i + 1}º ${r.p.name}: ${effectiveSide === "under" ? "ficou abaixo de" : "bateu mais de"} ${fmt1(line)} em ${market?.label.toLowerCase()} em ${r.hits} de ${seq.length} jogos, média ${fmt1(r.avg)}`}
            >
              <div className="nba6-num" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </div>
              <div className="nba6-who">
                <div className="nba6-name">
                  {r.p.name}
                  {r.p.position && <span>{r.p.position}</span>}
                  {r.substituteOf && <span>provável substituto</span>}
                  {tag && (
                    <span className={`nba6-tag${tag.cls}`}>{tag.label}</span>
                  )}
                </div>
                <NbaSeqCells seq={seq} line={line} side={effectiveSide} />
                <div>
                  {ticketButton({
                    name: r.p.name,
                    position: r.p.position ?? null,
                    sequence: seq,
                    benchZerosException:
                      r.p.unavailableReason === "banco" &&
                      exceedsMaxZeros(seq),
                  })}
                </div>
              </div>
              <NbaScore seq={seq} line={line} side={effectiveSide} />
            </article>
          );
        })}
        {ranked.length === 0 && unavailable.length === 0 && (
          <p className="nba6-empty">Nenhum jogador neste mercado.</p>
        )}
      </main>

      <footer className="nba6-footer">
        <span>Últimos 10 jogos · mais recente primeiro</span>
        {match.example && <span>dados de exemplo</span>}
      </footer>
      {match.note && <p className="nba6-note">{match.note}</p>}
    </div>
  );
}

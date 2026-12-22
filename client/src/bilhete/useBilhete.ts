import { api } from "../api";
import { TICKET_KEY, TICKET_REVISION_KEY, type TicketPick, loadTicket, loadTicketRevision, ticketPickForSync, ticketPicksJson } from "../bilhete/bilhete";
import { useEffect, useMemo, useRef, useState } from "react";

export function useBilhete() {
  // Bilhete do usuário (2026-12-17): a seleção dele, salva no
  // aparelho. Só aparece quando ele clica em "Bilhete" no topo
  // (2026-12-18: sem barra fixa embaixo à mostra) — na lista e na
  // página do jogo, nos dois esportes.
  const [ticket, setTicket] = useState<TicketPick[]>(loadTicket);
  const [ticketOpen, setTicketOpen] = useState(false);
  // Sincronização automática do bilhete com o servidor (2026-12-20,
  // aviso do bilhete): ao abrir, merge seguro — a seleção salva no
  // aparelho sobe e se junta à do servidor, nunca zerada por uma
  // resposta vazia; depois, cada adicionar/remover/limpar/mudar
  // linha ou lado sincroniza sozinho (replace com a revisão
  // conhecida, para remoção e limpar valerem também no servidor).
  // Sem passo manual e sem texto novo na tela: falha de rede só
  // tenta de novo em 30s e quando a conexão voltar; a seleção no
  // aparelho continua valendo o tempo todo.
  const ticketRef = useRef(ticket);
  ticketRef.current = ticket;
  const ticketInitialIdsRef = useRef<Set<string>>(
    new Set(ticket.map((pick) => pick.id)),
  );
  const ticketSyncRef = useRef({
    ready: false,
    revision: loadTicketRevision(),
    lastSentJson: "",
    inFlight: false,
    queued: false,
  });
  const runTicketSyncRef = useRef<() => void>(() => {});
  runTicketSyncRef.current = () => {
    const sync = ticketSyncRef.current;
    if (sync.inFlight) {
      sync.queued = true;
      return;
    }
    const sent = ticketRef.current;
    const sentJson = ticketPicksJson(sent);
    if (sync.ready && sentJson === sync.lastSentJson) return;
    sync.inFlight = true;
    let failed = false;
    const deletedPickIds = sync.ready
      ? []
      : [...ticketInitialIdsRef.current].filter(
          (id) => !sent.some((pick) => pick.id === id),
        );
    void api
      .syncTicket({
        scope: "principal",
        mode: sync.ready ? "replace" : "merge",
        baseRevision: sync.revision,
        deletedPickIds,
        picks: sent.map(ticketPickForSync),
      })
      .then((res) => {
        sync.ready = true;
        sync.revision = res.revision;
        try {
          window.localStorage.setItem(
            TICKET_REVISION_KEY,
            String(res.revision),
          );
        } catch {
          // Sem armazenamento, a próxima abertura faz merge de novo.
        }
        const merged = res.picks as TicketPick[];
        sync.lastSentJson = ticketPicksJson(merged);
        const current = ticketRef.current;
        if (ticketPicksJson(current) !== sync.lastSentJson) {
          if (ticketPicksJson(current) === sentJson) {
            // Nada mudou durante a chamada: adota o merge (pernas
            // que só estavam no servidor entram, nada some).
            setTicket(merged);
          } else {
            // Ele mexeu durante a chamada: junta o merge com a
            // seleção atual (a atual vence nos conflitos) e a
            // próxima rodada sincroniza o resultado.
            const byId = new Map(merged.map((pick) => [pick.id, pick]));
            for (const pick of current) byId.set(pick.id, pick);
            setTicket([...byId.values()]);
            sync.queued = true;
          }
        }
      })
      .catch(() => {
        // Falhou: só a tentativa agendada (30s) e o evento online
        // tentam de novo — nada de repetir em loop no finally.
        failed = true;
        window.setTimeout(() => runTicketSyncRef.current(), 30_000);
      })
      .finally(() => {
        sync.inFlight = false;
        if (
          !failed &&
          (sync.queued ||
            ticketPicksJson(ticketRef.current) !== sync.lastSentJson)
        ) {
          sync.queued = false;
          runTicketSyncRef.current();
        }
      });
  };
  useEffect(() => {
    try {
      window.localStorage.setItem(TICKET_KEY, JSON.stringify(ticket));
    } catch {
      // A seleção continua valendo nesta sessão sem armazenamento.
    }
    const sync = ticketSyncRef.current;
    if (sync.ready && ticketPicksJson(ticket) === sync.lastSentJson)
      return;
    const timer = window.setTimeout(
      () => runTicketSyncRef.current(),
      sync.ready ? 250 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [ticket]);
  useEffect(() => {
    const onOnline = () => runTicketSyncRef.current();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);
  const toggleTicketPick = (pick: TicketPick) =>
    setTicket((prev) => {
      if (prev.some((p) => p.id === pick.id))
        return prev.filter((p) => p.id !== pick.id);
      // Menos de de Assistências/Rebotes voltou nas Melhores
      // (2026-12-19), junto de faltas pessoais e lances livres
      // convertidos só de lá: perna do card entra como qualquer
      // outra. Na página do jogo o seletor segue sem Menos de
      // nesses dois mercados, então de lá essa perna não nasce.
      return [...prev, pick];
    });
  const ticketIds = useMemo(() => new Set(ticket.map((p) => p.id)), [ticket]);
  return { ticket, setTicket, ticketOpen, setTicketOpen, toggleTicketPick, ticketIds };
}

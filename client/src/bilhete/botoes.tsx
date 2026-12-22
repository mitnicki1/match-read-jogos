import { FOCUS_RING } from "../utilidades/texto-e-datas";
import { Check } from "lucide-react";

// Botão Bilhete no topo (2026-12-18): discreto, ao lado do tema;
// o bilhete só aparece quando o usuário clica aqui — nada de
// barra fixa embaixo à mostra. Contagem só quando há seleção, e
// um ponto vermelho quando algum selecionado tem alerta de
// escalação (banco/indisponível), sem precisar abrir.
export function TicketOpenButton({
  count,
  alerts,
  onOpen,
}: {
  count: number;
  alerts: number;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`Bilhete, ${
        count === 0
          ? "nenhum jogador selecionado"
          : `${count} ${count === 1 ? "jogador selecionado" : "jogadores selecionados"}`
      }${alerts > 0 ? `, ${alerts} com alerta de escalação` : ""}. Abrir`}
      onClick={onOpen}
      className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-[3px] border border-[var(--border)] px-2.5 text-[12px] text-[var(--dim)] ${FOCUS_RING}`}
    >
      Bilhete
      {count > 0 && (
        <span
          className="grid h-[18px] min-w-[18px] place-items-center rounded-[2px] bg-[var(--accent)] px-1 text-[11px] font-semibold text-[var(--on-accent)]"
          aria-hidden="true"
        >
          {count}
        </span>
      )}
      {alerts > 0 && (
        <span
          className="h-1.5 w-1.5 rounded-full bg-[var(--red)]"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

// Botão de seleção no jogador (2026-12-17): "+ Bilhete" coloca o
// jogador, naquele mercado, no bilhete; já selecionado,
// vira "No bilhete" e tocar de novo tira.
export function TicketButton({
  selected,
  playerName,
  statLabel,
  detail,
  onToggle,
}: {
  selected: boolean;
  playerName: string;
  statLabel: string;
  // Lado e linha do card (aba Melhores), para o nome acessível
  // distinguir o mesmo jogador em mercados/lados diferentes.
  detail?: string;
  onToggle: () => void;
}) {
  const what = detail ? `${detail} ${statLabel.toLowerCase()}` : statLabel;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={
        selected
          ? `Tirar ${playerName} do bilhete, ${what}`
          : `Adicionar ${playerName} ao bilhete, ${what}`
      }
      onClick={onToggle}
      className={`inline-flex min-h-[32px] items-center gap-1 rounded-[3px] border px-2 text-[11.5px] whitespace-nowrap ${FOCUS_RING} ${
        selected
          ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--text)]"
          : "border-[var(--border)] text-[var(--dim)]"
      }`}
    >
      {selected ? (
        <>
          <Check
            strokeWidth={1.8}
            className="h-3.5 w-3.5 text-[var(--green-text)]"
            aria-hidden="true"
          />
          No bilhete
        </>
      ) : (
        "+ Bilhete"
      )}
    </button>
  );
}

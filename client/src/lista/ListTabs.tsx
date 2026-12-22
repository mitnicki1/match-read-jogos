import { FOCUS_RING } from "../utilidades/texto-e-datas";

// Abas Jogos | Melhores (pedido do usuário, 2026-12-18), no mesmo
// padrão compacto da lista: texto com sublinhado fino no selecionado,
// como a faixa de dias. Fica nas duas listas (futebol e NBA), abaixo
// do menu por dia; a página do jogo não muda.
export function ListTabs({
  tab,
  onTabChange,
}: {
  tab: "jogos" | "melhores";
  onTabChange: (tab: "jogos" | "melhores") => void;
}) {
  return (
    <nav
      className="mt-2 flex gap-4 border-b border-[var(--border-soft)]"
      aria-label="Abas"
    >
      {(
        [
          ["jogos", "Jogos"],
          ["melhores", "Melhores"],
        ] as ["jogos" | "melhores", string][]
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={tab === value}
          onClick={() => onTabChange(value)}
          className={`relative min-h-[36px] px-0.5 text-[13px] ${FOCUS_RING} ${
            tab === value
              ? "font-semibold text-[var(--text)]"
              : "text-[var(--dim)]"
          }`}
        >
          {label}
          {tab === value && (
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

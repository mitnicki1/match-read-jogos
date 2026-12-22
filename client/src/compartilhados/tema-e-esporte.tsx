import { FOCUS_RING, type Sport, sportFromUrl } from "../utilidades/texto-e-datas";
import { Basketball } from "lucide-react";

// Theme (protótipo Jogo Final 2, escolhido em 2026-12-17): claro
// branco com seleção em preto e escuro grafite com amarelo, mesmo
// layout. The choice is kept on the device; with no saved choice
// the system mode decides.
export type Theme = "light" | "dark";
export const THEME_KEY = "jogos-tema";
export const FAVORITES_KEY = "jogos-favoritos";
export const NBA_FAVORITES_KEY = "jogos-nba-favoritos";

export function initialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage unavailable in this webview: fall through to the system.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

// Claro | Escuro segmentado, como no protótipo Jogo Final 2.
export function ThemeToggle({
  theme,
  onThemeChange,
}: {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}) {
  return (
    <span
      className="ml-auto flex shrink-0 overflow-hidden rounded-[3px] border border-[var(--border)]"
      role="group"
      aria-label="Tema"
    >
      {(
        [
          ["light", "Claro"],
          ["dark", "Escuro"],
        ] as [Theme, string][]
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => onThemeChange(value)}
          className={`min-h-[30px] px-2.5 text-[12px] ${FOCUS_RING} ${
            theme === value
              ? "bg-[var(--accent-soft)] text-[var(--text)]"
              : "text-[var(--dim)]"
          }`}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

export const SPORT_KEY = "jogos-esporte";

export function initialSport(): Sport {
  const fromUrl = sportFromUrl();
  if (fromUrl) return fromUrl;
  try {
    const saved = window.localStorage.getItem(SPORT_KEY);
    if (saved === "nba" || saved === "futebol") return saved;
  } catch {
    // Storage unavailable in this webview: football is the default.
  }
  return "futebol";
}

// Bola de futebol desenhada (o lucide não tem uma): círculo com o
// pentágono central e os raios, no mesmo traço fino dos outros ícones.
export function SoccerBall({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 7.5 16.3 10.6 14.6 15.7H9.4L7.7 10.6Z" />
      <path d="M12 7.5V2.2M16.3 10.6l5-1.6M14.6 15.7l3.1 4.3M9.4 15.7l-3.1 4.3M7.7 10.6l-5-1.6" />
    </svg>
  );
}

// Topo com as duas bolas (user request, 2026-12-17: seletor no topo
// com bola de futebol e bola de basquete): futebol | NBA, a escolha
// fica salva no aparelho.
export function SportToggle({
  sport,
  onSportChange,
}: {
  sport: Sport;
  onSportChange: (sport: Sport) => void;
}) {
  const options: { value: Sport; label: string }[] = [
    { value: "futebol", label: "Futebol" },
    { value: "nba", label: "NBA" },
  ];
  return (
    <span
      className="flex shrink-0 overflow-hidden rounded-[3px] border border-[var(--border)]"
      role="group"
      aria-label="Esporte"
    >
      {options.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={sport === value}
          aria-label={label}
          title={label}
          onClick={() => onSportChange(value)}
          className={`grid min-h-[30px] w-9 place-items-center ${FOCUS_RING} ${
            sport === value
              ? "bg-[var(--accent-soft)] text-[var(--text)]"
              : "text-[var(--dim)]"
          }`}
        >
          {value === "futebol" ? (
            <SoccerBall className="h-[17px] w-[17px]" />
          ) : (
            <Basketball strokeWidth={1.5} className="h-[17px] w-[17px]" aria-hidden="true" />
          )}
        </button>
      ))}
    </span>
  );
}

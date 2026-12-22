import { fmt1, fmt2 } from "../algorithms/core";
import { type ApprovedPlayer, type Regular } from "../algorithms/football";
import { type TicketControls } from "../bilhete/bilhete";
import { TicketButton } from "../bilhete/botoes";
import { FOCUS_RING } from "../utilidades/texto-e-datas";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";

// Copy a preset sequence (user request, 2026-12-12): tapping a
// player's boxes copies exactly the slash format they use elsewhere —
// "0/1/0/3/2/4/1", most recent first, no name, no average. The async
// clipboard API can be denied inside a webview, so a hidden-textarea
// fallback runs on failure; only a real success fires the
// "Médias copiadas" toast (see CopyToast).
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    throw new Error("clipboard unavailable");
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

export const COPIED_EVENT = "medias-copiadas";

// Short on-screen confirmation (user request, 2026-12-12): after a
// sequence is copied, a small toast reading "Médias copiadas" appears
// at the bottom of the screen and fades on its own. Any copy button
// fires COPIED_EVENT; this one listener owns the toast, so copying
// several players in a row just restarts the timer.
export function CopyToast() {
  const [visible, setVisible] = useState(false);
  const [text, setText] = useState("Médias copiadas");
  const timer = useRef<number | null>(null);
  useEffect(() => {
    const onCopied = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setText(detail || "Médias copiadas");
      setVisible(true);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setVisible(false), 2000);
    };
    window.addEventListener(COPIED_EVENT, onCopied);
    return () => {
      window.removeEventListener(COPIED_EVENT, onCopied);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center pb-safe"
      aria-live="polite"
    >
      {visible && (
        <p
          role="status"
          className="mb-[76px] inline-flex max-w-[calc(100vw-24px)] items-center gap-1.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[13px] shadow-sm"
        >
          <Check strokeWidth={1.6} className="h-3.5 w-3.5 text-[var(--green-text)]" aria-hidden="true" />
          {text}
        </p>
      )}
    </div>
  );
}

// The per-game sequence, most recent first, one box per game
// (intuitive-design pass, 2026-12-12: the slash string "2/0/1/3…"
// forced the eye to parse separators; boxes make each game and each
// zero scannable at a glance). The leftmost box is the most recent
// game and carries the accent border. Zeros are orange inside
// their box (not color alone). Screen readers hear the order
// announced and each zero named.
//
// The whole sequence is one copy button (user request, 2026-12-12):
// tapping the boxes — or the small copy icon after them — copies the
// preset slash format ("0/1/0/3/2/4/1") and shows the "Médias
// copiadas" toast; the icon briefly becomes a check on the row that
// was copied, and an orange note appears only if the copy truly fails.
// Boxes compactas (pedido do usuário, 2026-12-17: tipografia menor
// e compacta, cada jogador em um card) — ~19x18px boxes with an
// 11px number, aligned under the name instead of stretching full
// width, while the button's tap area stays 32px tall.
export function SequenceView({
  sequence,
  playerName,
}: {
  sequence: number[];
  playerName: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  if (sequence.length === 0) {
    return <span className="text-[var(--dim)]">—</span>;
  }
  const preset = sequence.join("/");
  const onCopy = async () => {
    const ok = await copyText(preset);
    setState(ok ? "copied" : "failed");
    if (ok) window.dispatchEvent(new Event(COPIED_EVENT));
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2000);
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={`Copiar sequência de ${playerName}: ${preset}`}
      title={`Copiar ${preset}`}
      className={`flex min-h-8 items-center gap-1.5 rounded-[2px] text-left active:bg-[var(--accent-soft)] ${FOCUS_RING}`}
    >
      <span className="flex flex-nowrap gap-[2.5px]" aria-hidden="true">
        {sequence.map((v, i) => (
          <span
            key={i}
            className={`grid h-[18px] w-[19px] text-[11px] min-[431px]:w-5 shrink-0 place-items-center rounded-[2px] border bg-[var(--surface)] leading-none ${
              v === 0
                ? "border-[var(--border-soft)] text-[var(--dim)]"
                : v >= 3
                  ? "border-[var(--accent)] font-semibold text-[var(--text)]"
                  : "border-[var(--border-soft)] text-[var(--text)]"
            }`}
          >
            {v}
          </span>
        ))}
      </span>
      {state === "copied" ? (
        <Check
          strokeWidth={1.6}
          className="h-3.5 w-3.5 shrink-0 text-[var(--green-text)]"
          aria-hidden="true"
        />
      ) : state === "failed" ? (
        <span className="min-w-0 text-[11px] leading-tight break-words whitespace-normal text-[var(--orange-text)]">
          Não copiou: {preset}
        </span>
      ) : null}
    </button>
  );
}

// Média + sequência na mesma linha, como no protótipo: a média com
// duas casas à esquerda ("3,60 / média") e as caixinhas ao lado.
export function AvgSeq({
  average,
  sequence,
  playerName,
}: {
  average: number;
  sequence: number[];
  playerName: string;
}) {
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <span className="min-w-[34px] shrink-0 text-center min-[431px]:min-w-[40px]">
        <span className="block text-[13.5px] leading-[1.15] font-semibold">
          {fmt2(average)}
        </span>
        <span className="block text-[9.5px] leading-[1.15] text-[var(--dim)]">
          média
        </span>
      </span>
      <SequenceView sequence={sequence} playerName={playerName} />
    </div>
  );
}

// Selo Regular (2026-12-12): o jogador constante que bateu a linha
// mostrada em 7 de 10 jogos ou mais, com a linha e a frequência —
// na etiqueta verde fina do protótipo.
export function RegularSeal({ regular }: { regular: Regular }) {
  return (
    <span className="rounded-[2px] border border-[var(--green)] px-1.5 py-[2.5px] text-[10px] leading-none whitespace-nowrap text-[var(--green-text)]">
      Regular · linha {fmt1(regular.line)} · {regular.hits} de {regular.games}
    </span>
  );
}

// Etiqueta amarela do destaque de valor, como no protótipo; a linha
// do jogador também ganha o fundo amarelo claro.
export function DestaqueTag() {
  return (
    <span className="rounded-[2px] border border-[var(--highlight)] bg-[var(--highlight)] px-1.5 py-[2.5px] text-[10px] leading-none font-semibold whitespace-nowrap text-[var(--on-highlight)]">
      Destaque
    </span>
  );
}

// Selo Banco (2026-12-18): laranja vivo sólido com texto escuro
// em negrito, bem visível nos temas Claro 2 e Escuro 8 — antes era
// contorno cinza apagado e o jogador no banco passava batido. O
// card do jogador também ganha faixa e fundo laranja suave (ver
// PlayerRow); o substituto continua logo abaixo dele.
export function BancoTag() {
  return (
    <span className="rounded-[2px] border border-[var(--bench)] bg-[var(--bench)] px-2 py-[3px] text-[10.5px] leading-none font-bold whitespace-nowrap text-[var(--on-bench)]">
      Banco
    </span>
  );
}

export function PlayerRow({
  player,
  ticket,
}: {
  player: ApprovedPlayer;
  ticket: TicketControls;
}) {
  const { regular } = player;
  const adjustmentPct = player.adjustmentPct;
  const ariaParts: string[] = [player.name];
  if (player.position) ariaParts.push(player.position);
  if (player.bench) ariaParts.push("começou no banco, sem selo Regular");
  else if (player.doubt) ariaParts.push("em dúvida para o jogo, sem selo Regular");
  if (player.substituteOf)
    ariaParts.push(`provável substituto de ${player.substituteOf}`);
  if (player.benchSubstitute)
    ariaParts.push(
      `quem entrou no lugar dele: ${player.benchSubstitute.name}, média ${fmt1(player.benchSubstitute.average)}`,
    );
  if (regular)
    ariaParts.push(
      `regular: bateu a linha ${fmt1(regular.line)} em ${regular.hits} de ${regular.games} jogos`,
    );
  else if (player.contextReason)
    ariaParts.push(`contexto contra: ${player.contextReason}`);
  if (adjustmentPct !== null)
    ariaParts.push(
      `ajuste pelo confronto de ${adjustmentPct > 0 ? "+" : ""}${adjustmentPct}% nesta estatística`,
    );
  return (
    <li
      aria-label={ariaParts.join(", ")}
      className={`rounded-[3px] border px-2.5 py-2 break-words ${
        player.bench
          ? "border-[var(--bench)] bg-[var(--bench-soft)] shadow-[inset_3px_0_0_var(--bench)]"
          : player.highlighted
            ? "border-[var(--highlight)] bg-[var(--highlight-soft)]"
            : "border-[var(--border)] bg-[var(--surface-alt)]"
      }`}
    >
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span className="text-[13px] leading-tight font-semibold break-words whitespace-normal">
            {player.name}
          </span>
          {player.position && (
            <span className="text-[11px] whitespace-nowrap text-[var(--dim)]">
              {player.position}
            </span>
          )}
          {regular && <RegularSeal regular={regular} />}
          {player.highlighted && <DestaqueTag />}
          {player.bench ? (
            <BancoTag />
          ) : player.doubt ? (
            <span className="rounded-[2px] border border-[var(--red)] px-1.5 py-[2.5px] text-[10px] leading-none whitespace-nowrap text-[var(--red-text)]">
              Dúvida
            </span>
          ) : null}
          {/* Linha visível só pela exceção do banco com mais de
              3 zeros (2026-12-18) não oferece "+ Bilhete"; quem
              já estava selecionado mantém o botão para tirar,
              sem apagar a seleção salva. */}
          {(!player.benchZerosException ||
            ticket.isSelected(player.name)) && (
            <span className="ml-auto">
              <TicketButton
                selected={ticket.isSelected(player.name)}
                playerName={player.name}
                statLabel={ticket.statLabel}
                onToggle={() => ticket.toggle(player)}
              />
            </span>
          )}
        </div>
        <AvgSeq
          average={player.average}
          sequence={player.sequence}
          playerName={player.name}
        />
        {adjustmentPct !== null && player.average > 0 && (
          <p className="mt-1 text-[11.5px] leading-snug break-words text-[var(--dim)]">
            Expectativa{" "}
            <span className="text-[12px] text-[var(--text)]">
              {fmt1(player.average * (1 + adjustmentPct / 100))}
            </span>{" "}
            neste confronto ({adjustmentPct > 0 ? "+" : ""}
            {adjustmentPct}%)
          </p>
        )}
        {!regular && player.contextReason && (
          <p className="mt-0.5 text-[11.5px] leading-snug break-words text-[var(--dim)]">
            <span className="text-[var(--orange-text)]">Contexto contra</span> ·{" "}
            {player.contextReason}
          </p>
        )}
        {player.substituteOf && (
          <p className="mt-1">
            <span className="inline-block max-w-full rounded-[2px] border border-[var(--border)] px-1.5 py-[2.5px] text-[10px] leading-tight break-words whitespace-normal text-[var(--dim)]">
              Provável substituto de {player.substituteOf}
            </span>
          </p>
        )}
        {player.benchSubstitute && (
          <div className="mt-2 ml-3 border-l border-[var(--border)] pl-2.5">
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] text-[var(--dim)]">
              <span>
                <span aria-hidden="true">↳</span> Provável substituto:{" "}
                <strong className="font-semibold text-[var(--text)]">
                  {player.benchSubstitute.name}
                </strong>
                {player.benchSubstitute.position && (
                  <> · {player.benchSubstitute.position}</>
                )}
              </span>
              {player.benchSubstitute.unavailableReason === "banco" ? (
                <BancoTag />
              ) : player.benchSubstitute.unavailableReason === "duvida" ? (
                <span className="rounded-[2px] border border-[var(--red)] px-1.5 py-[2.5px] text-[10px] leading-none whitespace-nowrap text-[var(--red-text)]">
                  Dúvida
                </span>
              ) : null}
              {/* Substituto ele mesmo no banco com mais de 3
                  zeros (2026-12-18): visível marcado na
                  sub-linha, sem "+ Bilhete" — salvo tirar quem
                  já estava selecionado, sem apagar a seleção. */}
              {(!player.benchSubstitute.benchZerosException ||
                ticket.isSelected(player.benchSubstitute.name)) && (
                <span className="ml-auto">
                  <TicketButton
                    selected={ticket.isSelected(player.benchSubstitute.name)}
                    playerName={player.benchSubstitute.name}
                    statLabel={ticket.statLabel}
                    onToggle={() =>
                      player.benchSubstitute &&
                      ticket.toggle(player.benchSubstitute)
                    }
                  />
                </span>
              )}
            </span>
            <AvgSeq
              average={player.benchSubstitute.average}
              sequence={player.benchSubstitute.sequence}
              playerName={player.benchSubstitute.name}
            />
          </div>
        )}
    </li>
  );
}

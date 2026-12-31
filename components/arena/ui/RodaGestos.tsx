"use client";
import { useRef } from "react";
import { EMOTES, VAGAS, vagaPorPonto } from "@/lib/arena/emotes";

/** Bonequinho de cada gesto (silhueta simples, uma pose por gesto). */
function Figura({ id }: { id: string }) {
  const braco: Record<string, string> = { soul: "M0 -8 L-12 -20 M0 -8 L12 2", twist: "M0 -8 L-13 -4 M0 -8 L13 -14", hiphop: "M0 -8 L-10 4 M0 -8 L14 -4" };
  const perna: Record<string, string> = { soul: "M0 6 L-8 22 M0 6 L10 20", twist: "M0 6 L-5 22 M0 6 L9 22", hiphop: "M0 6 L-11 18 M0 6 L6 22" };
  return (
    <g fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round">
      <circle cx="0" cy="-17" r="4.6" fill="currentColor" stroke="none" />
      <path d="M0 -10 L0 6" />
      <path d={braco[id] ?? braco.soul} />
      <path d={perna[id] ?? perna.soul} />
    </g>
  );
}

const R1 = 78, R2 = 170, C = 190;
const pt = (r: number, a: number) => `${(C + Math.sin(a) * r).toFixed(1)} ${(C - Math.cos(a) * r).toFixed(1)}`;
/** Fatia de rosca da vaga `i` (a vaga 0 fica em cima, centrada). */
function fatia(i: number) {
  const g = 0.035, a1 = ((i - 0.5) / VAGAS) * Math.PI * 2 + g, a2 = ((i + 0.5) / VAGAS) * Math.PI * 2 - g;
  return `M ${pt(R1, a1)} L ${pt(R2, a1)} A ${R2} ${R2} 0 0 1 ${pt(R2, a2)} L ${pt(R1, a2)} A ${R1} ${R1} 0 0 0 ${pt(R1, a1)} Z`;
}

/**
 * Roda de gestos (tecla B). Controlada: `sel` é a vaga em destaque. Com `livre` (lobby, mouse solto) ela mesma lê o ponteiro;
 * na partida o mouse está travado na mira e quem manda `sel` é o laço do jogo, com um cursor virtual.
 */
export function RodaGestos({ sel, livre = false, onSel, onUsar, onFechar }: { sel: number; livre?: boolean; onSel?: (i: number) => void; onUsar: (i: number) => void; onFechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const mover = (e: React.PointerEvent) => {
    if (!livre || !ref.current) return;
    const b = ref.current.getBoundingClientRect(), k = b.width / 380;
    onSel?.(vagaPorPonto(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2), 40 * k, 190 * k));
  };
  const atual = sel >= 0 ? EMOTES[sel] : undefined;
  return (
    <div className="ar-roda" data-livre={livre ? "1" : "0"} role="dialog" aria-label="Roda de gestos" onPointerMove={mover} onPointerDown={mover} onClick={(e) => { if (!livre) return; if (e.target === e.currentTarget) onFechar(); else if (sel >= 0 && EMOTES[sel]) onUsar(sel); }}>
      <div className="ar-roda-tabs"><b>Gestos</b><span>Vestiário 1/1</span></div>
      <div className="ar-roda-disco" ref={ref}>
        <svg viewBox="0 0 380 380" aria-hidden="true">
          {Array.from({ length: VAGAS }, (_, i) => {
            const e = EMOTES[i], a = (i / VAGAS) * Math.PI * 2, ic = pt((R1 + R2) / 2, a).split(" ").map(Number);
            return (
              <g key={i} className="ar-roda-vaga" data-sel={sel === i ? "1" : "0"} data-vazia={e ? "0" : "1"}>
                <path d={fatia(i)} />
                <g transform={`translate(${ic[0]} ${ic[1]}) scale(1.45)`}>
                  {e ? <Figura id={e.id} /> : <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity="0.45"><path d="M-7 0 H7 M0 -7 V7" /></g>}
                </g>
                {e && (() => { const lx = C + Math.sin(a) * (R2 + 16), ly = C - Math.cos(a) * (R2 + 16), sx = Math.sin(a); return <text x={lx} y={ly + 4} textAnchor={sx > 0.3 ? "start" : sx < -0.3 ? "end" : "middle"} className="ar-roda-nome">{e.nome}</text>; })()}
              </g>
            );
          })}
        </svg>
        <div className="ar-roda-miolo">
          <small>{atual ? `Gesto ${sel + 1}` : "Gestos"}</small>
          <b>{atual ? atual.nome : "Escolha"}</b>
        </div>
      </div>
      {livre ? <p className="ar-roda-dica">Toque ou clique no gesto para usar <i /> fora da roda fecha</p> : <p className="ar-roda-dica"><kbd>B</kbd> soltar para usar <i /> <kbd>1</kbd>–<kbd>8</kbd> uso rápido <i /> <kbd>Esc</kbd> fechar</p>}
    </div>
  );
}

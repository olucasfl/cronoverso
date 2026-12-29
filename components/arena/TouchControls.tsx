"use client";

import { useEffect, useRef, useState } from "react";
import { saveTouchPrefs, touch, type TouchState } from "@/lib/arena/touch";

type BtnKey = "fire" | "jump" | "Q" | "E" | "SHIFT" | "V" | "R" | "RMB";
export interface TouchAbility { key: string; remaining: number; total: number; nome: string }
interface Props { abilities: TouchAbility[]; ult: number; onPause(): void; hidden?: boolean }

const LABEL: Record<string, string> = { SHIFT: "Shift", RMB: "Def", V: "Ult" };
const R_STICK = 56;

/** Botão que segura enquanto o dedo está nele; o arrasto a partir do botão de tiro também gira a câmera. */
function Btn({ k, className, children, look }: { k: BtnKey; className: string; children: React.ReactNode; look?: boolean }) {
  const id = useRef<number | null>(null), last = useRef({ x: 0, y: 0 });
  return (
    <button
      type="button" className={className} data-k={k} aria-label={k}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); id.current = e.pointerId; last.current = { x: e.clientX, y: e.clientY }; touch[k] = true; navigator.vibrate?.(8); }}
      onPointerMove={(e) => { if (look && id.current === e.pointerId) { touch.lookDX += e.clientX - last.current.x; touch.lookDY += e.clientY - last.current.y; last.current = { x: e.clientX, y: e.clientY }; } }}
      onPointerUp={(e) => { if (id.current === e.pointerId) { id.current = null; touch[k] = false; } }}
      onPointerCancel={() => { id.current = null; touch[k] = false; }}
      onContextMenu={(e) => e.preventDefault()}
    >{children}</button>
  );
}

export default function TouchControls({ abilities, ult, onPause, hidden }: Props) {
  const [stick, setStick] = useState<{ bx: number; by: number; tx: number; ty: number } | null>(null);
  const [prefs, setPrefs] = useState({ assist: touch.assist, autoFire: touch.autoFire });
  const moveId = useRef<number | null>(null), lookId = useRef<number | null>(null), lookLast = useRef({ x: 0, y: 0 }), fsTried = useRef(false);

  useEffect(() => {
    touch.active = true;
    return () => { touch.active = false; touch.moveX = touch.moveY = 0; for (const k of ["fire", "jump", "Q", "E", "SHIFT", "V", "R", "RMB"] as const) touch[k] = false; };
  }, []);

  /** Tela cheia e paisagem: só funcionam depois de um toque do jogador, então tenta no primeiro. */
  const tryFullscreen = () => {
    if (fsTried.current) return; fsTried.current = true;
    const el = document.documentElement;
    Promise.resolve(el.requestFullscreen?.()).then(() => (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.("landscape")).catch(() => undefined);
  };

  const flip = (k: keyof Pick<TouchState, "assist" | "autoFire">) => { touch[k] = !touch[k]; saveTouchPrefs(); setPrefs({ assist: touch.assist, autoFire: touch.autoFire }); };

  const key = (k: string) => abilities.find((a) => a.key === k);
  const slot = (k: string, cls: string) => {
    const a = key(k); if (!a) return null;
    const cd = a.total > 0 && a.remaining > 0 ? Math.min(1, a.remaining / a.total) : 0;
    const ready = k === "V" ? ult >= 100 : cd === 0;
    return (
      <Btn key={k} k={k as BtnKey} className={`tc-btn tc-${cls}`}>
        <i className="tc-cd" style={{ transform: `scaleY(${k === "V" ? 1 - Math.min(1, ult / 100) : cd})` }} />
        <b>{LABEL[k] ?? k}</b><small>{a.nome}</small>
        {ready && k === "V" && <u className="tc-ready" />}
      </Btn>
    );
  };

  return (
    <div className="tc-root" data-hidden={hidden ? "1" : "0"} onContextMenu={(e) => e.preventDefault()}>
      {/* zona de mira: todo o lado direito; arrastar gira a câmera */}
      <div
        className="tc-look"
        onPointerDown={(e) => { e.preventDefault(); tryFullscreen(); if (lookId.current !== null) return; lookId.current = e.pointerId; lookLast.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (lookId.current === e.pointerId) { touch.lookDX += e.clientX - lookLast.current.x; touch.lookDY += e.clientY - lookLast.current.y; lookLast.current = { x: e.clientX, y: e.clientY }; } }}
        onPointerUp={(e) => { if (lookId.current === e.pointerId) lookId.current = null; }}
        onPointerCancel={() => { lookId.current = null; }}
      />
      {/* joystick flutuante: aparece onde o polegar encosta no lado esquerdo */}
      <div
        className="tc-move"
        onPointerDown={(e) => {
          e.preventDefault(); tryFullscreen(); if (moveId.current !== null) return; moveId.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect(); setStick({ bx: e.clientX - r.left, by: e.clientY - r.top, tx: e.clientX - r.left, ty: e.clientY - r.top });
        }}
        onPointerMove={(e) => {
          if (moveId.current !== e.pointerId) return;
          // o retângulo e o ponto são lidos aqui: dentro do atualizador de estado o currentTarget do evento já é nulo
          const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
          setStick((s) => {
            if (!s) return s;
            let dx = px - s.bx, dy = py - s.by; const d = Math.hypot(dx, dy);
            if (d > R_STICK) { dx = (dx / d) * R_STICK; dy = (dy / d) * R_STICK; }
            // ao esticar demais, a base acompanha o dedo (o polegar não precisa voltar ao centro)
            const nb = d > R_STICK * 1.6 ? { bx: s.bx + (px - s.bx) * 0.15, by: s.by + (py - s.by) * 0.15 } : { bx: s.bx, by: s.by };
            const m = Math.hypot(dx, dy) / R_STICK, dead = 0.12;
            const f = m < dead ? 0 : (m - dead) / (1 - dead);
            touch.moveX = m > 0 ? (dx / (m * R_STICK)) * f : 0; touch.moveY = m > 0 ? (dy / (m * R_STICK)) * f : 0;
            return { ...nb, tx: nb.bx + dx, ty: nb.by + dy };
          });
        }}
        onPointerUp={(e) => { if (moveId.current === e.pointerId) { moveId.current = null; touch.moveX = touch.moveY = 0; setStick(null); } }}
        onPointerCancel={() => { moveId.current = null; touch.moveX = touch.moveY = 0; setStick(null); }}
      >
        {stick ? (
          <div className="tc-stick" style={{ transform: `translate(${stick.bx - R_STICK - 8}px, ${stick.by - R_STICK - 8}px)` }}>
            <span style={{ transform: `translate(${stick.tx - stick.bx}px, ${stick.ty - stick.by}px)` }} />
          </div>
        ) : <div className="tc-stick-hint" aria-hidden="true"><span /></div>}
      </div>

      <Btn k="fire" className="tc-btn tc-fire" look><b>Atirar</b></Btn>
      <Btn k="jump" className="tc-btn tc-jump"><b>Pular</b></Btn>
      {slot("V", "V")}{slot("Q", "Q")}{slot("E", "E")}{slot("SHIFT", "SHIFT")}{slot("R", "R")}{slot("RMB", "RMB")}

      <div className="tc-top">
        <button type="button" className="tc-chip" data-on={prefs.autoFire ? "1" : "0"} onClick={() => flip("autoFire")}>Tiro auto</button>
        <button type="button" className="tc-chip" data-on={prefs.assist ? "1" : "0"} onClick={() => flip("assist")}>Mira assistida</button>
        <button type="button" className="tc-pause" aria-label="Pausar" onClick={onPause}><span /><span /></button>
      </div>

      <div className="tc-rotate" role="alert"><div className="tc-phone" /><p>Gire o celular</p><small>O jogo roda de lado, com o aparelho deitado.</small></div>
    </div>
  );
}

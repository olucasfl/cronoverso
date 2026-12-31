"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronsUp, Crosshair, HandFist } from "lucide-react";
import { saveTouchPrefs, touch, type TouchState } from "@/lib/arena/touch";
import { carregarLayout, escalar, manterNaTela, mover, mudou, salvarLayout, varsCss, type Ajuste, type BotaoId, type Layout } from "@/lib/arena/toqueLayout";
import { vibrar } from "@/lib/arena/vibrar";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { AbilityGlyph } from "./ui/Glyph";
import { shortName } from "./ui/abilityIcons";

type BtnKey = BotaoId;
export interface TouchAbility { key: string; remaining: number; total: number; nome: string }
interface Props { hero: HeroId; abilities: TouchAbility[]; ult: number; onPause(): void; onGestos?(): void; /** Treino livre: os atalhos H, U e T viram botões. */ /** Herói só de corpo a corpo: o botão de tiro vira "Bater" e o golpe rápido separado some. */ corpo?: boolean; treino?: { cdFast: boolean; botsOff: boolean; onBots(): void; onHero(): void; onUlt(): void; onCd(): void }; hidden?: boolean; editing?: boolean; onDoneEditing?(): void }

const RING = 2 * Math.PI * 21;

/** Rosto do botão: ícone do poder, anel de recarga que se enche e o número de segundos; a legenda curta fica embaixo (data-cap). */
function Face({ hero, k, p, ready, secs }: { hero: HeroId; k: AbilityKey | "melee"; p: number; ready: boolean; secs?: number }) {
  return (
    <>
      <svg className="tc-ring" viewBox="0 0 48 48" aria-hidden="true"><circle className="tc-ring-t" cx="24" cy="24" r="21" /><circle className="tc-ring-f" cx="24" cy="24" r="21" strokeDasharray={RING} strokeDashoffset={RING * (1 - p)} transform="rotate(-90 24 24)" /></svg>
      <AbilityGlyph hero={hero} k={k} className="tc-ic" />
      {!ready && secs !== undefined && <b className="tc-secs">{secs}</b>}
      {ready && k === "R" && <u className="tc-ready" />}
    </>
  );
}
const R_STICK = 56;

/** Botão que segura enquanto o dedo está nele; o arrasto a partir do botão de tiro também gira a câmera. */
function Btn({ k, className, children, look, aj, edit, cap, ...rest }: { cap?: string; "data-ready"?: string; k: BtnKey; className: string; children: React.ReactNode; look?: boolean; aj?: Ajuste; edit?: { selected: boolean; onSelect(): void; onDrag(dx: number, dy: number): void; onDrop(rect: DOMRect): void } }) {
  const id = useRef<number | null>(null), last = useRef({ x: 0, y: 0 });
  // Editando: o botão não joga, só é escolhido e arrastado.
  if (edit) {
    return (
      <button
        type="button" className={className} data-k={k} data-cap={cap} data-ready={rest["data-ready"]} aria-label={`Mover ${k}`} data-sel={edit.selected ? "1" : "0"} data-edit="1" style={varsCss(aj)}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); id.current = e.pointerId; last.current = { x: e.clientX, y: e.clientY }; edit.onSelect(); }}
        onPointerMove={(e) => { if (id.current === e.pointerId) { edit.onDrag(e.clientX - last.current.x, e.clientY - last.current.y); last.current = { x: e.clientX, y: e.clientY }; } }}
        onPointerUp={(e) => { if (id.current === e.pointerId) { id.current = null; edit.onDrop(e.currentTarget.getBoundingClientRect()); } }}
        onPointerCancel={(e) => { id.current = null; edit.onDrop(e.currentTarget.getBoundingClientRect()); }}
        onContextMenu={(e) => e.preventDefault()}
      >{children}</button>
    );
  }
  return (
    <button
      type="button" className={className} data-k={k} data-cap={cap} data-ready={rest["data-ready"]} aria-label={cap ?? k} style={varsCss(aj)}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); id.current = e.pointerId; last.current = { x: e.clientX, y: e.clientY }; touch[k] = true; vibrar("botao"); }}
      onPointerMove={(e) => { if (look && id.current === e.pointerId) { touch.lookDX += e.clientX - last.current.x; touch.lookDY += e.clientY - last.current.y; last.current = { x: e.clientX, y: e.clientY }; } }}
      onPointerUp={(e) => { if (id.current === e.pointerId) { id.current = null; touch[k] = false; } }}
      onPointerCancel={() => { id.current = null; touch[k] = false; }}
      onContextMenu={(e) => e.preventDefault()}
    >{children}</button>
  );
}

export default function TouchControls({ hero, abilities, ult, onPause, onGestos, corpo, treino, hidden, editing, onDoneEditing }: Props) {
  const [stick, setStick] = useState<{ bx: number; by: number; tx: number; ty: number } | null>(null);
  const stickRef = useRef<{ bx: number; by: number; tx: number; ty: number } | null>(null);
  const soltarStick = () => { moveId.current = null; stickRef.current = null; touch.moveX = touch.moveY = 0; setStick(null); };
  const [prefs, setPrefs] = useState({ assist: touch.assist, autoFire: touch.autoFire });
  const [layout, setLayout] = useState<Layout>(carregarLayout);
  const [sel, setSel] = useState<BtnKey>("fire");
  const edit = (k: BtnKey) => editing ? {
    selected: sel === k, onSelect: () => setSel(k),
    onDrag: (dx: number, dy: number) => setLayout((l) => ({ ...l, [k]: mover(l[k], dx, dy, window.innerWidth, window.innerHeight) })),
    // soltou fora da tela: volta para dentro e guarda
    onDrop: (rect: DOMRect) => setLayout((l) => { const n = { ...l, [k]: manterNaTela(l[k] ?? { dx: 0, dy: 0, s: 1 }, rect, window.innerWidth, window.innerHeight) }; salvarLayout(n); return n; }),
  } : undefined;
  const tamanho = (passos: number) => setLayout((l) => { const n = { ...l, [sel]: escalar(l[sel], passos) }; salvarLayout(n); return n; });
  const restaurar = () => { setLayout({}); salvarLayout({}); };
  const moveId = useRef<number | null>(null), lookId = useRef<number | null>(null), lookLast = useRef({ x: 0, y: 0 }), fsTried = useRef(false);

  useEffect(() => {
    touch.active = true;
    return () => { touch.active = false; touch.moveX = touch.moveY = 0; for (const k of ["fire", "jump", "melee", "Q", "E", "SHIFT", "V", "R", "RMB"] as const) touch[k] = false; };
  }, []);

  /** Tela cheia e paisagem: só funcionam depois de um toque do jogador, então tenta no primeiro. */
  const tryFullscreen = () => {
    if (fsTried.current) return; fsTried.current = true;
    const el = document.documentElement;
    Promise.resolve(el.requestFullscreen?.()).then(() => (screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.("landscape")).catch(() => undefined);
  };

  const flip = (k: keyof Pick<TouchState, "assist" | "autoFire">) => { touch[k] = !touch[k]; saveTouchPrefs(); setPrefs({ assist: touch.assist, autoFire: touch.autoFire }); };

  const key = (k: string) => abilities.find((a) => a.key === k);
  const slot = (k: AbilityKey, cls: string) => {
    // a Ultimate (R) não vem na lista de poderes: o anel dela é a carga de 0 a 100
    const a = k === "R" ? { remaining: ult >= 100 ? 0 : 1, total: 1 } : key(k);
    if (!a) return null;
    const left = a.total > 0 ? Math.min(1, a.remaining / a.total) : 0;
    const ready = k === "R" ? ult >= 100 : left === 0;
    const p = k === "R" ? Math.min(1, ult / 100) : 1 - left;
    const secs = k === "R" ? Math.floor(ult) : a.remaining >= 10 ? Math.ceil(a.remaining) : Number(a.remaining.toFixed(1));
    return (
      <Btn key={k} k={k as BtnKey} className={`tc-btn tc-${cls}`} cap={shortName(hero, k)} data-ready={ready ? "1" : "0"} aj={layout[k as BtnKey]} edit={edit(k as BtnKey)}>
        <Face hero={hero} k={k} p={p} ready={ready} secs={secs} />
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
          const r = e.currentTarget.getBoundingClientRect(); const n0 = { bx: e.clientX - r.left, by: e.clientY - r.top, tx: e.clientX - r.left, ty: e.clientY - r.top }; stickRef.current = n0; setStick(n0);
        }}
        onPointerMove={(e) => {
          if (moveId.current !== e.pointerId) return;
          // o retângulo e o ponto são lidos aqui: dentro do atualizador de estado o currentTarget do evento já é nulo
          const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
          // a conta e a escrita em `touch` acontecem agora, não dentro do atualizador de estado: ele roda no render, depois do
          // pointerup, e devolvia o movimento antigo (o herói seguia andando depois de soltar o analógico)
          const s = stickRef.current; if (!s) return;
          let dx = px - s.bx, dy = py - s.by; const d = Math.hypot(dx, dy);
          if (d > R_STICK) { dx = (dx / d) * R_STICK; dy = (dy / d) * R_STICK; }
          // ao esticar demais, a base acompanha o dedo (o polegar não precisa voltar ao centro)
          const nb = d > R_STICK * 1.6 ? { bx: s.bx + (px - s.bx) * 0.15, by: s.by + (py - s.by) * 0.15 } : { bx: s.bx, by: s.by };
          const m = Math.hypot(dx, dy) / R_STICK, dead = 0.12;
          const f = m < dead ? 0 : (m - dead) / (1 - dead);
          touch.moveX = m > 0 ? (dx / (m * R_STICK)) * f : 0; touch.moveY = m > 0 ? (dy / (m * R_STICK)) * f : 0;
          const n = { ...nb, tx: nb.bx + dx, ty: nb.by + dy }; stickRef.current = n; setStick(n);
        }}
        onPointerUp={(e) => { if (moveId.current === e.pointerId) soltarStick(); }}
        onPointerCancel={soltarStick}
        onLostPointerCapture={(e) => { if (moveId.current === e.pointerId) soltarStick(); }}
      >
        {stick ? (
          <div className="tc-stick" style={{ transform: `translate(${stick.bx - R_STICK - 8}px, ${stick.by - R_STICK - 8}px)` }}>
            <span style={{ transform: `translate(${stick.tx - stick.bx}px, ${stick.ty - stick.by}px)` }} />
          </div>
        ) : <div className="tc-stick-hint" aria-hidden="true"><span /></div>}
      </div>

      <Btn k="fire" className="tc-btn tc-fire" cap={corpo ? "Bater" : "Atirar"} look aj={layout.fire} edit={edit("fire")}>{corpo ? <HandFist className="tc-ic tc-ic-fire" strokeWidth={2.4} aria-hidden="true" /> : <Crosshair className="tc-ic tc-ic-fire" strokeWidth={2.4} aria-hidden="true" />}</Btn>
      <Btn k="jump" className="tc-btn tc-jump" cap="Pular" aj={layout.jump} edit={edit("jump")}><ChevronsUp className="tc-ic" strokeWidth={2.4} aria-hidden="true" /></Btn>
      {!corpo && <Btn k="melee" className="tc-btn tc-melee" cap="Golpe" aj={layout.melee} edit={edit("melee")}><AbilityGlyph hero={hero} k="melee" className="tc-ic" /></Btn>}
      {slot("V", "V")}{slot("Q", "Q")}{slot("E", "E")}{slot("SHIFT", "SHIFT")}{slot("R", "R")}{slot("RMB", "RMB")}

      {editing && (
        <div className="tc-edit" role="dialog" aria-label="Ajustar botões">
          <p>Toque num botão e arraste. Selecionado: <b>{sel === "fire" ? (corpo ? "Bater" : "Atirar") : sel === "jump" ? "Pular" : sel === "melee" ? "Golpe" : sel}</b></p>
          <div>
            <button type="button" className="tc-chip" onClick={() => tamanho(-1)} aria-label="Diminuir botão">Menor</button>
            <button type="button" className="tc-chip" onClick={() => tamanho(1)} aria-label="Aumentar botão">Maior</button>
            <button type="button" className="tc-chip" onClick={restaurar} disabled={!Object.values(layout).some(mudou)}>Restaurar</button>
            <button type="button" className="tc-chip" data-on="1" onClick={() => onDoneEditing?.()}>Pronto</button>
          </div>
        </div>
      )}
      {treino && !editing && (
        <div className="tc-train" role="group" aria-label="Atalhos do treino">
          <button type="button" className="tc-chip" onClick={() => { vibrar("botao"); treino.onHero(); }}>Trocar herói</button>
          <button type="button" className="tc-chip" onClick={() => { vibrar("botao"); treino.onUlt(); }}>Ult 100%</button>
          <button type="button" className="tc-chip" data-on={treino.cdFast ? "1" : "0"} onClick={() => { vibrar("botao"); treino.onCd(); }}>Recarga rápida</button>
          <button type="button" className="tc-chip" data-on={treino.botsOff ? "1" : "0"} onClick={() => { vibrar("botao"); treino.onBots(); }}>{treino.botsOff ? "Inimigos passivos" : "Inimigos ativos"}</button>
        </div>
      )}
      <div className="tc-top" hidden={editing}>
        <button type="button" className="tc-chip" data-on={prefs.autoFire ? "1" : "0"} onClick={() => flip("autoFire")}>{corpo ? "Golpe auto" : "Tiro auto"}</button>
        <button type="button" className="tc-chip" data-on={prefs.assist ? "1" : "0"} onClick={() => flip("assist")}>Mira assistida</button>
        {onGestos && <button type="button" className="tc-chip" onClick={onGestos} aria-label="Abrir gestos">Gestos</button>}
        <button type="button" className="tc-pause" aria-label="Pausar" onClick={onPause}><span /><span /></button>
      </div>

      <div className="tc-rotate" role="alert"><div className="tc-phone" /><p>Gire o celular</p><small>O jogo roda de lado, com o aparelho deitado.</small></div>
    </div>
  );
}

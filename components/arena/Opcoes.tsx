"use client";

import { useEffect, useRef, useState } from "react";
import { AudioPanel } from "./AudioPanel";
import { Preferencias } from "./Preferencias";
import "./ui/telas.css";
import type { AudioPrefs, Canal } from "@/lib/arena/audio/mix";
import { ESCALAS, PRESETS, QUALIDADES, bloomAtivo, lerQualidade, type Qualidade } from "@/lib/arena/graficos";
import { carregarPrefs, definirPref, prefs, SENS_LIMITES, type Prefs } from "@/lib/arena/prefs";

const KEY_Q = "cronoverso:arena:qualidade";
const KEY_ABA = "cronoverso.arena.opcoes.aba";
type Aba = "video" | "audio" | "controles" | "jogabilidade" | "conta";
const ABAS: { id: Aba; nome: string; resumo: string }[] = [
  { id: "video", nome: "Vídeo & FPS", resumo: "Qualidade gráfica, resolução e contador de FPS. Se o jogo travar, comece pelo preset Desempenho." },
  { id: "audio", nome: "Áudio", resumo: "Volume geral e de cada canal: música, efeitos, vozes e interface. Clique no teste para ouvir antes de salvar." },
  { id: "controles", nome: "Controles", resumo: "Mira, câmera e botões de toque. Tudo é salvo na hora e vale na próxima partida." },
  { id: "jogabilidade", nome: "Jogabilidade", resumo: "Ajudas e informações na tela durante a partida." },
  { id: "conta", nome: "Conta", resumo: "Seu usuário e quem pode convidar você para uma sala." },
];
const DICAS: Record<string, { t: string; d: string }> = {
  preset: { t: "Preset gráfico", d: "Define de uma vez a resolução interna, o brilho e a qualidade das sombras. Desempenho é o mais leve; Alto liga brilho e sombras mais nítidas." },
  brilho: { t: "Brilho (bloom)", d: "Halo luminoso em efeitos de energia (raios, repulsores, Ultimates). É o item que mais pesa na placa de vídeo: desligue se o FPS cair." },
  resolucao: { t: "Resolução", d: "Escala da imagem 3D. 1x é a resolução nativa da tela; abaixo disso fica mais borrado e mais rápido. O jogo também ajusta sozinho se o FPS cair." },
  fps: { t: "Mostrar FPS", d: "Mostra o contador de quadros por segundo no canto da tela, no lobby e na partida." },
  sens: { t: "Sensibilidade da mira", d: "Quão rápido a câmera gira com o mouse ou o dedo. Ajuste até acertar o alvo sem passar dele." },
  camera: { t: "Câmera e mira", d: "Campo de visão, eixo vertical invertido, vibração e efeitos de câmera (tremor ao tomar dano ou usar Ultimate)." },
  magnetismo: { t: "Magnetismo de mira", d: "Puxa levemente a mira para o inimigo mais próximo do centro quando você atira. Só afeta os seus tiros." },
  numeros: { t: "Números de dano", d: "Mostra o dano causado em cima do alvo. Desligue para uma tela mais limpa." },
  convites: { t: "Convites", d: "Quem pode mandar convite de sala para você. Em Amigos, só quem está na sua lista de amigos." },
};

/** Celular fraco começa em Desempenho; o resto, em Médio. */
export function aparelhoFraco() {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return !!window.matchMedia?.("(pointer: coarse)").matches && ((nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4);
}
export function qualidadeSalva(): Qualidade {
  try { return lerQualidade(localStorage.getItem(KEY_Q), aparelhoFraco()); } catch { return lerQualidade(null, aparelhoFraco()); }
}

/** O que cada tela injeta: o áudio (motor ou partida) e os ganchos que precisam mexer no jogo ao vivo. */
export interface OpcoesBase {
  audio: AudioPrefs; onAudio(p: Partial<AudioPrefs>): void; onPreview(c: Canal): void; onResetAudio(): void;
  /** Chamado depois de mudar preset, brilho ou escala: a partida relê tudo e reaplica. */
  onGraficos?(): void; onSens?(n: number): void; onFps?(v: boolean): void; onAjustarToque?(): void;
  /** `@usuario` da conta, quando há login. */
  username?: string | null;
  /** Atalhos da conta (perfil, amigos…). */
  atalhos?: { nome: string; onClick(): void }[];
}

export function Opcoes({ onClose, ...b }: OpcoesBase & { onClose(): void }) {
  const [aba, setAba] = useState<Aba>(() => { try { const a = localStorage.getItem(KEY_ABA); const leg = a === "graficos" ? "video" : a; return ABAS.some((x) => x.id === leg) ? (leg as Aba) : "video"; } catch { return "video"; } });
  const [p, setP] = useState<Prefs>(() => ({ ...carregarPrefs() }));
  const [q, setQ] = useState<Qualidade>(qualidadeSalva);
  const fechar = useRef(onClose);
  useEffect(() => { fechar.current = onClose; });
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => { definirPref(k, v); setP({ ...prefs }); };
  const escolherAba = (a: Aba) => { setAba(a); try { localStorage.setItem(KEY_ABA, a); } catch { /* sem armazenamento */ } };

  // ESC fecha só as Opções (a captura impede que o jogo trate o mesmo ESC como "continuar")
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === "Escape" || e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); fechar.current(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, []);

  const mudarQualidade = (nova: Qualidade) => {
    setQ(nova);
    try { localStorage.setItem(KEY_Q, nova); } catch { /* sem armazenamento */ }
    set("bloom", null); definirPref("escalaRes", null); setP({ ...prefs }); // trocar de preset volta o brilho e a escala ao padrão dele
    b.onGraficos?.();
  };
  const brilho = bloomAtivo(q, p.bloom), escala = p.escalaRes ?? PRESETS[q].escala;

  const [dica, setDica] = useState<string | null>(null);
  const foco = (k: string) => ({ onMouseEnter: () => setDica(k), onFocusCapture: () => setDica(k) });
  const d = dica ? DICAS[dica] : null;
  const atual = ABAS.find((x) => x.id === aba)!;
  const pr = PRESETS[q];

  return (
    <div className="ar-opc-bg" onClick={onClose}>
      <div className="ar-opc ux-opc" role="dialog" aria-modal="true" aria-label="Opções" onClick={(e) => e.stopPropagation()}>
        <header className="ar-opc-head">
          <h2>Opções</h2>
          <button type="button" className="ar-opc-x" onClick={onClose} aria-label="Fechar opções"><span aria-hidden="true">×</span><small>ESC</small></button>
        </header>
        <div className="ar-opc-tabs" role="tablist" aria-label="Seções das opções">
          {ABAS.map((a) => <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} onClick={() => { escolherAba(a.id); setDica(null); }}>{a.nome}</button>)}
        </div>
        <div className="ar-opc-body ux-opc-body" role="tabpanel">
          <div className="ux-opc-l">
            {aba === "audio" && <div {...foco("audio")}><AudioPanel audio={b.audio} onAudio={b.onAudio} onPreview={b.onPreview} onReset={b.onResetAudio} /></div>}

            {aba === "video" && (
              <div className="ar-opc-sec">
                <div className="ar-opc-group" role="radiogroup" aria-label="Preset gráfico" {...foco("preset")}>
                  <span className="ar-opc-lab">Preset</span>
                  {QUALIDADES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={q === x.id} onClick={() => mudarQualidade(x.id)}>{x.nome}</button>)}
                </div>
                <label className="ar-check" {...foco("brilho")}><input type="checkbox" checked={brilho} onChange={(e) => { set("bloom", e.target.checked); b.onGraficos?.(); }} /> Brilho (bloom) em efeitos de energia</label>
                <div className="ar-opc-group" role="radiogroup" aria-label="Escala de resolução" {...foco("resolucao")}>
                  <span className="ar-opc-lab">Resolução</span>
                  {ESCALAS.map((x) => <button key={x} type="button" role="radio" aria-checked={escala === x} onClick={() => { set("escalaRes", x); b.onGraficos?.(); }}>{x.toFixed(2).replace(/0$/, "")}x</button>)}
                </div>
                <label className="ar-check" {...foco("fps")}><input type="checkbox" checked={p.mostrarFps} onChange={(e) => { set("mostrarFps", e.target.checked); b.onFps?.(e.target.checked); }} /> Mostrar FPS</label>
              </div>
            )}

            {aba === "controles" && (
              <div className="ar-opc-sec ar-opts">
                <label {...foco("sens")}>Sensibilidade da mira <b>{p.sensibilidade.toFixed(1)}x</b>
                  <input type="range" min={SENS_LIMITES.min} max={SENS_LIMITES.max} step="0.1" value={p.sensibilidade} onChange={(e) => { const n = Number(e.target.value); set("sensibilidade", n); b.onSens?.(n); }} />
                </label>
                <div className="ux-opc-grp" {...foco("camera")}><Preferencias onAjustarToque={b.onAjustarToque} /></div>
              </div>
            )}

            {aba === "jogabilidade" && (
              <div className="ar-opc-sec ar-opts">
                <label className="ar-check" {...foco("magnetismo")}><input type="checkbox" checked={p.magnetismo} onChange={(e) => set("magnetismo", e.target.checked)} /> Magnetismo de mira nos seus tiros</label>
                <label className="ar-check" {...foco("numeros")}><input type="checkbox" checked={p.numerosDano} onChange={(e) => set("numerosDano", e.target.checked)} /> Números de dano na tela</label>
              </div>
            )}

            {aba === "conta" && (
              <div className="ar-opc-sec">
                <p className="ar-opc-user"><span className="ar-opc-lab">Conta</span><b>{b.username ? `@${b.username}` : "Sem login"}</b></p>
                <div className="ar-opc-group" role="radiogroup" aria-label="Permitir convites" {...foco("convites")}>
                  <span className="ar-opc-lab">Permitir convites de</span>
                  <button type="button" role="radio" aria-checked={p.convites === "todos"} onClick={() => set("convites", "todos")}>Todos</button>
                  <button type="button" role="radio" aria-checked={p.convites === "amigos"} onClick={() => set("convites", "amigos")}>Amigos</button>
                </div>
                {(b.atalhos ?? []).length > 0 && (
                  <div className="ar-opc-links">{b.atalhos!.map((a) => <button key={a.nome} type="button" onClick={() => { onClose(); a.onClick(); }}>{a.nome}</button>)}</div>
                )}
              </div>
            )}
          </div>

          <aside className="ux-opc-r" aria-live="polite">
            <h3>{d?.t ?? atual.nome}</h3>
            <p>{d?.d ?? atual.resumo}</p>
            {aba === "video" && (
              <dl className="ux-opc-spec" aria-label="O que o preset atual faz">
                <div><dt>Resolução interna</dt><dd>{escala.toFixed(2).replace(/0$/, "")}x</dd></div>
                <div><dt>Brilho (bloom)</dt><dd>{brilho ? "Ligado" : "Desligado"}</dd></div>
                <div><dt>Sombras</dt><dd>{pr.sombra}px, a cada {pr.sombraACada} quadros</dd></div>
                <div><dt>Contador de FPS</dt><dd>{p.mostrarFps ? "Visível" : "Oculto"}</dd></div>
              </dl>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Botão de engrenagem + "OPÇÕES" do topo; abre/fecha com ESC fora da partida. */
export function BotaoOpcoes({ aberto, onToggle }: { aberto: boolean; onToggle(): void }) {
  return (
    <button type="button" className="ar-opc-btn" aria-haspopup="dialog" aria-expanded={aberto} onClick={onToggle}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 01-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 01-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 012.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 012.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z" />
      </svg>
      <span>Opções</span>
    </button>
  );
}

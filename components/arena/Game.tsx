"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Sfx } from "@/lib/arena/audio";
import { emptyInput, type Combatant, type Input } from "@/lib/arena/core/kit";
import { EscMenu, type Qualidade, type SalaInfo } from "./EscMenu";
import { createGameNet, type NetBoot } from "@/lib/arena/online/net/gameNet";
import { Match, RULES, type Orb, type OnlineSlot, type Alert, type Banner, type HudSnap, type KillEntry, type MatchConfig, type Summary } from "@/lib/arena/core/match";
import { clamp, flat, yawDir } from "@/lib/arena/core/math";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { readPad, EMPTY_PAD, type PadState } from "@/lib/arena/gamepad";
import { touch, isTouchDevice, loadTouchPrefs, assistAim } from "@/lib/arena/touch";
import TouchControls from "./TouchControls";
import { HEROES } from "@/lib/arena/heroes";
import { KITS, VISUALS } from "@/lib/arena/kits";
import { loadRecord, nextRecord, saveRecord } from "@/lib/arena/records";
import { Minions } from "@/lib/arena/render/Minions";
import { Poeira } from "@/lib/arena/render/Poeira";
import { vibrar, vibrador } from "@/lib/arena/vibrar";
import { carregarPrefs, prefs } from "@/lib/arena/prefs";
import { manterTelaLigada } from "@/lib/arena/telaLigada";
import { buildArena, type ArenaScene } from "@/lib/arena/render/ArenaScene";
import { instantiateHero, type HeroInstance } from "@/lib/arena/render/AssetPipeline";
import { locoPose } from "@/lib/arena/render/locoPose";
import { HeroPoser, type PoseSpec } from "@/lib/arena/render/Rig";
import { LocoBrain } from "@/lib/arena/render/locoBrain";
import { SelectiveBloom } from "@/lib/arena/render/SelectiveBloom";
import { applyLoco, isSpecial, newLoco, stepLoco, type LocoState, type Spec } from "@/lib/arena/render/locomotion";
import type { HeroVisual } from "@/lib/arena/render/visual";
import "./arena.css";
import { Hud, PauseMenu, SummaryView, type Pop } from "./GameUi";
import { Minimap } from "./Minimap";
import { RepeticaoMorte } from "./Repeticao";
import { Gravador, type Corpo, type Golpe, type Repeticao } from "@/lib/arena/replay";
import { registrarPartida } from "@/lib/social/friends";
import { actionsFor, isHeld, loadBindings, saveBindings, type Bindings } from "@/lib/arena/core/keybinds";
import { miniData, type MiniData } from "@/lib/arena/core/minimap";

const ABS: AbilityKey[] = ["Q", "E", "SHIFT", "V", "R", "RMB"];

/** Abertura da partida: a câmera orbita o herói por 2,5 s e, dos 2,1 s em diante, encaixa atrás das costas. */
const INTRO_ORBITA = 2.5, INTRO_ENCAIXE = 2.1;

interface View { brain: LocoBrain; loco: LocoState; sil?: THREE.Mesh; aura?: THREE.Group; id: string; hero: HeroId; inst: HeroInstance; poser: HeroPoser; visual: HeroVisual; tag: HTMLDivElement; hpFill: HTMLElement; fury?: THREE.MeshStandardMaterial[] }
/** Trajes escuros (Tecelão): um brilho de base azulado para o preto não virar silhueta nos mapas noturnos. */
function liftDark(inst: HeroInstance) {
  inst.model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      const s = mt as THREE.MeshStandardMaterial;
      if (s.emissive) { s.emissiveMap = null; s.emissive.set("#2b3045"); s.emissiveIntensity = 0.7; s.needsUpdate = true; }
      if (s.color && s.color.getHex() < 0x181818) s.color.set("#1c2238");
      if (typeof s.roughness === "number") s.roughness = Math.min(s.roughness, 0.55);
    }
  });
}

/** Sentinela de treino: silhueta robótica (cabeça, ombros, tronco, núcleo brilhante) com cor de destaque por alvo. */
function makeSentinel(color: number, h: number) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x2a3550, metalness: 0.7, roughness: 0.35 });
  const trim = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3 });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, (y - 0.5) * h, z); m.castShadow = true; g.add(m); return m; };
  part(new THREE.CylinderGeometry(0.42, 0.5, 0.08 * h, 12), body, 0, 0.04);                    // base
  part(new THREE.BoxGeometry(0.16, 0.34 * h, 0.16), body, 0, 0.22);                               // coluna
  part(new THREE.BoxGeometry(0.62, 0.38 * h, 0.34), body, 0, 0.55);                               // tronco
  part(new THREE.SphereGeometry(0.2, 12, 8), trim, 0, 0.58, 0.17);                                // núcleo
  part(new THREE.SphereGeometry(0.2, 12, 8), body, -0.43, 0.7);                                   // ombros
  part(new THREE.SphereGeometry(0.2, 12, 8), body, 0.43, 0.7);
  part(new THREE.BoxGeometry(0.12, 0.3 * h, 0.12), body, -0.48, 0.5);                             // braços
  part(new THREE.BoxGeometry(0.12, 0.3 * h, 0.12), body, 0.48, 0.5);
  part(new THREE.SphereGeometry(0.22, 14, 10), body, 0, 0.86);                                    // cabeça
  part(new THREE.BoxGeometry(0.3, 0.06, 0.1), trim, 0, 0.87, 0.18);                               // visor
  part(new THREE.TorusGeometry(0.46, 0.02, 6, 28).rotateX(Math.PI / 2), trim, 0, 0.8);            // anel de ombros
  return g;
}

/**
 * Chefe Sombrio: o modelo real do herói com material corrompido (carbono preto fosco, brilho roxo-carmesim nas partes que já emitiam luz)
 * e uma aura escura pulsante aos pés. Devolve a aura para animar.
 */
function corruptBoss(inst: HeroInstance, scale: number): THREE.Group {
  const dark = new THREE.Color("#07060a"), glow = new THREE.Color("#c01cff"), crimson = new THREE.Color("#4a0620");
  inst.model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      const s = mt as THREE.MeshStandardMaterial;
      const lit = !!s.emissiveMap || (s.emissive && s.emissive.getHex() !== 0 && (s.emissiveIntensity ?? 0) > 0);
      if (s.color) s.color.multiplyScalar(0.1).lerp(dark, 0.55);
      if ("metalness" in s) { s.metalness = 0.55; s.roughness = 0.42; }
      if (s.emissive) { s.emissive.copy(lit ? glow : crimson); s.emissiveIntensity = lit ? 2.4 : 0.35; }
    }
  });
  // chifres e espinhos de ombro: o "herói sombrio" lê como vilão pela silhueta (preto e vermelho, como os modelos de referência)
  const box = new THREE.Box3().setFromObject(inst.model); const top = (box.max.y - box.min.y) / Math.max(0.5, scale);
  const hornMat = new THREE.MeshStandardMaterial({ color: "#1a0508", emissive: "#ff2a3c", emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.35 });
  const horn = (x: number, y: number, z: number, rz: number, rx: number, len: number, r: number) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, len, 8), hornMat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); inst.pivot.add(m); m.castShadow = true;
  };
  horn(0.13, top - 0.02, 0.0, -0.45, -0.25, 0.5, 0.06); horn(-0.13, top - 0.02, 0.0, 0.45, -0.25, 0.5, 0.06);
  horn(0.42, top * 0.82, -0.02, -1.1, 0, 0.42, 0.07); horn(-0.42, top * 0.82, -0.02, 1.1, 0, 0.42, 0.07);
  horn(0.0, top * 0.72, -0.28, 0, -1.2, 0.5, 0.06);
  const aura = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#0a0210", transparent: true, opacity: 0.55, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#c01cff", transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.8, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff2a55", transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  for (const mesh of [disc, ring, ring2]) { mesh.position.y = 0.04; mesh.renderOrder = 2; aura.add(mesh); }
  aura.userData = { ring, ring2 };
  aura.scale.setScalar(1 / Math.max(0.5, scale)); // o pivô já está ampliado; a aura mantém tamanho fixo
  inst.pivot.add(aura);
  return aura;
}
function pulseAura(aura: THREE.Group, t: number) {
  const { ring, ring2 } = aura.userData as { ring: THREE.Mesh; ring2: THREE.Mesh };
  if (aura.parent) aura.quaternion.copy(aura.parent.quaternion).invert(); // a aura fica deitada no chão mesmo com o chefe voando inclinado
  const k = 0.5 + 0.5 * Math.sin(t * 3);
  ring.scale.setScalar(1 + k * 0.18); (ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + k * 0.45;
  ring2.scale.setScalar(1.15 - k * 0.2); (ring2.material as THREE.MeshBasicMaterial).opacity = 0.35 + (1 - k) * 0.5;
}
function disposeAura(aura?: THREE.Group) {
  aura?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
}
/** Fúria do chefe: o traje escuro ganha brilho roxo emissivo que pulsa (guarda os materiais para animar). */
function furyBoss(inst: HeroInstance): THREE.MeshStandardMaterial[] {
  const mats: THREE.MeshStandardMaterial[] = [];
  inst.model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      const s = mt as THREE.MeshStandardMaterial;
      if (!s.emissive) continue;
      s.emissive.set("#7a2bff"); s.emissiveIntensity = 1.4; if (s.color) s.color.lerp(new THREE.Color("#2a0a50"), 0.5);
      mats.push(s);
    }
  });
  return mats;
}
interface Props {
  cfg: MatchConfig; onExit(): void; onRematch(): void;
  /** Partida online: papel (anfitrião, convidado ou espectador), sala e quem está conectado. */
  net?: NetBoot;
  /** Vagas atuais da sala (muda durante a partida: troca de herói, time, espectador). */
  roster?: OnlineSlot[];
  /** Dados da sala para o menu Esc online. */
  room?: SalaInfo;
  /** Anfitrião: um round começou/terminou (a sala bloqueia a troca de time só durante ele). */
  onRound?(live: boolean): void;
  /** Espectador: o anfitrião já criou o meu corpo (entrei como jogador). */
  onBody?(): void;
}

/** Nome e uma linha para cada item do mapa (aparece ao mirar nele). */
const ORB_TIP: Record<string, { nome: string; desc: (n: number) => string } | undefined> = {
  health: { nome: "Cura", desc: (n) => `Recupera ${n} de vida` },
  supply: { nome: "Suprimento", desc: () => "Vida e carga de Ultimate" },
  ult: { nome: "Ultimate", desc: (n) => `+${n}% de carga da Ultimate` },
  cdr: { nome: "Recarga", desc: (n) => `Reduz ${n} s das recargas` },
  haste: { nome: "Fúria", desc: (n) => `+${n}% de velocidade e dano por 6 s` },
  supreme: { nome: "Orbe Supremo", desc: (n) => `+${n}% de Ultimate e escudo` },
};
const tipDir = new THREE.Vector3(), tipV = new THREE.Vector3();

/** Celular com pouca memória ou poucos núcleos começa na qualidade de desempenho; o jogador troca no menu e a escolha fica guardada. */
function qualidadeInicial(): Qualidade {
  if (typeof window === "undefined") return "padrao";
  try {
    const salva = localStorage.getItem("cronoverso:arena:qualidade");
    if (salva === "padrao" || salva === "performance") return salva;
  } catch { /* sem armazenamento: segue o padrão do aparelho */ }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const toque = window.matchMedia?.("(pointer: coarse)").matches;
  return toque && ((nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4) ? "performance" : "padrao";
}

export default function Game({ cfg, onExit, onRematch, net, roster, room, onRound, onBody }: Props) {
  const onRoundRef = useRef(onRound); onRoundRef.current = onRound;
  const onBodyRef = useRef(onBody); onBodyRef.current = onBody;
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const fpsEl = useRef<HTMLSpanElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const ctl = useRef<{ resume(): void; pause(): void; setVolume(v: number): void; setMuted(m: boolean): void; setQualidade(q: Qualidade): void } | null>(null);
  const [snap, setSnap] = useState<HudSnap | null>(null);
  const [tab, setTab] = useState(false);
  const miniSrc = useRef<(() => MiniData) | null>(null);
  const [kills, setKills] = useState<KillEntry[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [corte, setCorte] = useState(1); // sobe a cada troca de cena (entrada na partida, pódio): véu escuro que some em 450 ms
  const [view, setView] = useState<"podium" | "table">("podium");
  const [sound, setSound] = useState({ muted: false, volume: 0.5 });
  const [sens, setSens] = useState(1);
  const [showFps, setShowFps] = useState(true);
  const [qualidade, setQualidade] = useState<Qualidade>(qualidadeInicial);
  useEffect(() => { ctl.current?.setQualidade(qualidade); try { localStorage.setItem("cronoverso:arena:qualidade", qualidade); } catch { /* ignora */ } }, [qualidade]);
  const [pad, setPad] = useState(false);
  const [lockHint, setLockHint] = useState(false);
  const [touchMode, setTouchMode] = useState(false);
  useEffect(() => { if (isTouchDevice()) { loadTouchPrefs(); setTouchMode(true); } }, []);
  // preferências do jogador e tela sempre acesa enquanto a partida está aberta
  useEffect(() => { carregarPrefs(); vibrador.ligar(prefs.vibracao); return manterTelaLigada(navigator, document); }, []);
  const [ajustandoToque, setAjustandoToque] = useState(false);
  const [morte, setMorte] = useState<{ rep: Repeticao; mapa: Pick<MiniData, "radius" | "terrain" | "point"> | null; fechada: boolean } | null>(null);
  const [binds, setBinds] = useState<Bindings>(() => loadBindings());
  const state = useRef({ paused: false, sens: 1, binds });
  state.current.sens = sens;
  state.current.binds = binds;

  const resume = useCallback(() => ctl.current?.resume(), []);
  const netProp = useRef(net); netProp.current = net;
  const netRef = useRef<ReturnType<typeof createGameNet> | null>(null);
  const [netWait, setNetWait] = useState(!!net && net.role !== "host");
  const [semSinal, setSemSinal] = useState(false);
  const [gpuPerdida, setGpuPerdida] = useState(false);
  const [semGrafico, setSemGrafico] = useState(false);
  const [spec, setSpec] = useState<{ nome: string; modo: "jogador" | "livre"; papel: string } | null>(null);
  // sala mudou no meio da partida: o anfitrião aplica as trocas no próximo renascimento/round
  useEffect(() => {
    if (!roster || !netRef.current) return;
    netRef.current.syncRoster(roster);
  }, [roster]);
  useEffect(() => { netRef.current?.setClients(net?.clients ?? []); }, [net?.clients]);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch { setSemGrafico(true); return; }
    // celular que troca de app perde o contexto WebGL: avisa e deixa o navegador devolver (preventDefault permite restaurar)
    const aoPerderGpu = (e: Event) => { e.preventDefault(); setGpuPerdida(true); };
    const aoVoltarGpu = () => setGpuPerdida(false);
    renderer.domElement.addEventListener("webglcontextlost", aoPerderGpu);
    renderer.domElement.addEventListener("webglcontextrestored", aoVoltarGpu);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "ar-canvas"; el.appendChild(renderer.domElement);

    const urlMap = new URLSearchParams(window.location.search).get("mapa");
    const match = new Match({ ...cfg, map: (["bifrost", "heliporto", "neon", "santuario", "simulacao"].includes(urlMap ?? "") ? urlMap : cfg.map) as MatchConfig["map"] });
    const netBoot = netProp.current;
    const world = match.world, player = match.player;
    const arena: ArenaScene = buildArena(renderer, match.map.id, match.map);
    miniSrc.current = () => miniData(match);
    // "como você morreu": grava os últimos segundos e congela quando o corpo do jogador cai
    const gravador = new Gravador();
    let estavaVivo = true, hpAntes = player.hp;
    const nomes = () => Object.fromEntries(world.combatants.map((c) => [c.id, match.nameOf(c.id)]));
    const scene = arena.scene;
    const poeira = new Poeira(scene);
    const minions = new Minions(scene);
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 400);
    const fxRoot = new THREE.Group(); scene.add(fxRoot);
    interface Warn { mesh: THREE.Group; fill: THREE.Mesh; ring: THREE.Mesh; r: number; t: number; dur: number; blast: boolean }
    const warns: Warn[] = [];
    const mkWarn = (x: number, z: number, r: number, dur: number, blast: boolean, color: string) => {
      const g = new THREE.Group(); g.position.set(x, 0.07, z);
      const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
      fill.renderOrder = ring.renderOrder = 3; g.add(fill, ring); fxRoot.add(g); warns.push({ mesh: g, fill, ring, r, t: 0, dur: Math.max(0.1, dur), blast });
    };
    const addWarn = (x: number, z: number, r: number, dur: number) => mkWarn(x, z, r, dur, false, "#ff3a5a");
    const addBlast = (x: number, z: number, r: number) => mkWarn(x, z, r, 0.45, true, "#ffc21a");
    const nc = document.createElement("canvas"); nc.width = nc.height = 64;
    const nx = nc.getContext("2d")!; const id = nx.createImageData(64, 64);
    for (let i = 0; i < id.data.length; i += 4) { const r = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = r; id.data[i + 3] = 255; }
    nx.putImageData(id, 0, 0);
    const noise = new THREE.CanvasTexture(nc); noise.wrapS = noise.wrapT = THREE.RepeatWrapping;

    const sfx = new Sfx(); sfx.resume();
    const gnet = netBoot ? createGameNet(match, netBoot) : null;
    netRef.current = gnet;
    const online = !!gnet;
    (window as unknown as { __arenaNet?: unknown }).__arenaNet = gnet ? { role: gnet.role, get ping() { return gnet.pingMs; }, get route() { return gnet.route; } } : undefined;

    // ---------- entrada ----------
    let yaw = Math.PI, pitch = -0.12; // começa olhando para o centro
    yaw = Math.atan2(player.pos.x, player.pos.z) + 0; // aponta para o centro da arena
    const down = new Set<string>();
    // espectador: quem segue, câmera livre e a lista de quem dá para seguir
    let followId: string | null = null, freeCam = false, specActive = false, specList: Combatant[] = [];
    const fc = { x: 0, y: 14, z: 22 };
    const cycleFollow = (dir: number) => {
      if (!specList.length) return;
      const i = specList.findIndex((c) => c.id === followId);
      followId = specList[(i + dir + specList.length * 2) % specList.length].id;
    };
    const pressedQ: Partial<Record<AbilityKey, boolean>> = {};
    let lmbDown = false, rmbDown = false, lmbPressed = false, jumpPressed = false, doubleJump = false, lastJump = -9, padPrev = { jump: false, fire: false, pause: false, Q: false, E: false, SHIFT: false, V: false, R: false, RMB: false };
    const input: Input = emptyInput();
    let paused = false, ended = false, summaryShown = false;
    const setPausedBoth = (p: boolean) => { paused = p; state.current.paused = p; setPaused(p); };

    /** Roteia uma tecla ou botão do mouse pelas ações que o jogador configurou. Devolve true se alguma ação usa o código. */
    const route = (code: string, d: boolean): boolean => {
      const acts = actionsFor(state.current.binds, code);
      for (const a of acts) {
        if (a === "jump") { if (d && !paused) { jumpPressed = true; const n = performance.now(); if (n - lastJump < 280) doubleJump = true; lastJump = n; } }
        else if (a === "lmb") { if (d) { if (!paused) { lmbDown = true; lmbPressed = true; } } else lmbDown = false; }
        else if (a === "rmb") { if (d) { if (!paused) { rmbDown = true; pressedQ.RMB = true; } } else rmbDown = false; }
        else if (a === "Q" || a === "E" || a === "SHIFT" || a === "V" || a === "R") { if (d && !paused) pressedQ[a] = true; }
      }
      return acts.length > 0;
    };
    const onKey = (e: KeyboardEvent, d: boolean) => {
      if (e.repeat) { if (actionsFor(state.current.binds, e.code).length && !paused) e.preventDefault(); return; }
      if (d) down.add(e.code); else down.delete(e.code);
      if (route(e.code, d) && !paused) e.preventDefault();
      if (d && !paused && cfg.mode === "treino") { if (e.code === "KeyH") match.cycleHero(); else if (e.code === "KeyU") match.fillUlt(); }
      if (d && specActive && !paused) {
        if (!freeCam && (e.code === "KeyA" || e.code === "ArrowLeft")) cycleFollow(-1);
        else if (!freeCam && (e.code === "KeyD" || e.code === "ArrowRight")) cycleFollow(1);
        else if (e.code === "KeyC" && netBoot?.role === "spectator") freeCam = !freeCam;
      }
      if (d && (e.code === "KeyP" || e.code === "Escape") && !ended) { if (paused) ctl.current?.resume(); else ctl.current?.pause(); }
    };
    const kd = (e: KeyboardEvent) => { if (e.code === "Tab") { e.preventDefault(); if (!paused) setTab(true); return; } onKey(e, true); };
    const ku = (e: KeyboardEvent) => { if (e.code === "Tab") { e.preventDefault(); setTab(false); return; } onKey(e, false); };
    const tabOff = () => setTab(false);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", tabOff);
    const canvas = renderer.domElement;
    // gancho de automação: sem pointer lock a partida roda igual (a mira vem de __arenaGame.look)
    const noLock = (window as unknown as { __arenaNoLock?: boolean }).__arenaNoLock === true;
    const lock = () => {
      if (noLock || document.pointerLockElement === canvas) return;
      try { const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => undefined); } catch { /* sem pointer lock: segue só com controle */ }
    };
    const md = (e: MouseEvent) => {
      if (paused || ended) return;
      if (document.pointerLockElement !== canvas) lock();
      const code = `Mouse${e.button}`;
      if (specActive && !freeCam && e.button === 0) cycleFollow(1);
      down.add(code); if (route(code, true) && e.button > 2) e.preventDefault();
    };
    const mu = (e: MouseEvent) => { const code = `Mouse${e.button}`; down.delete(code); route(code, false); };
    const noMenu = (e: Event) => e.preventDefault();
    let ignoreMouseUntil = 0;
    // Chrome às vezes entrega um movementX gigante (ao travar o mouse ou num quadro lento): vira giro de câmera sem ninguém mexer.
    const mm = (e: MouseEvent) => { if (document.pointerLockElement === canvas && !paused) {
      if (performance.now() < ignoreMouseUntil || Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return; const s = 0.0025 * state.current.sens; yaw -= e.movementX * s; pitch = clamp(pitch - e.movementY * s * (prefs.invertirY ? -1 : 1), -1.1, 1.1); } };
    canvas.addEventListener("contextmenu", noMenu); canvas.addEventListener("mousedown", md); window.addEventListener("mouseup", mu); window.addEventListener("mousemove", mm);
    let hadLock = false;
    const plc = () => {
      if (noLock) return;
      const locked = document.pointerLockElement === canvas;
      setLockHint(!locked && !paused && !ended);
      if (locked) { hadLock = true; ignoreMouseUntil = performance.now() + 120; setLockHint(false); }
      else if (hadLock && !ended) { hadLock = false; if (!paused) ctl.current?.pause(); }
    };
    document.addEventListener("pointerlockchange", plc);
    const vis = () => { if (document.hidden && !ended && !paused) ctl.current?.pause(); };
    document.addEventListener("visibilitychange", vis);
    const onTouchDev = isTouchDevice();
    if (!onTouchDev) lock();
    setLockHint(!noLock && !onTouchDev);

    // ---------- visuais ----------
    const views = new Map<string, View>();
    const loading = new Set<string>();
    let alive = true;
    const dummyMeshes = new Map<string, THREE.Object3D>();
    const makeTag = (c: Combatant) => {
      const tag = document.createElement("div"); tag.className = "ar-tag";
      const nm = document.createElement("span"); nm.textContent = match.nameOf(c.id);
      const st = document.createElement("em");
      const bar = document.createElement("i"); const fill = document.createElement("b"); bar.appendChild(fill);
      tag.append(nm, st, bar); tags.current?.appendChild(tag);
      if (c.boss) tag.dataset.boss = "1";
      tag.dataset.team = c.team === player.team && c.team !== "solo" ? "ally" : "foe";
      return { tag, fill, st };
    };
    const ensureView = (c: Combatant) => {
      if (c.cls) return;
      if (c.hero === "dummy") {
        if (dummyMeshes.has(c.id) || c.cls) return;
        const color = ({ dummy0: 0xd24a3a, dummy1: 0xe08a2f, dummy2: 0x9b4cff } as Record<string, number>)[c.id] ?? 0xd24a3a;
        const m = makeSentinel(color, c.height);
        scene.add(m); dummyMeshes.set(c.id, m);
        const { tag, fill, st } = makeTag(c); (m.userData as { tag: HTMLDivElement; fill: HTMLElement; st: HTMLElement; last: string }) = { tag, fill, st, last: "" };
        return;
      }
      if (views.has(c.id) || loading.has(c.id)) return;
      loading.add(c.id);
      instantiateHero(c.hero as HeroId, renderer.capabilities.getMaxAnisotropy()).then((inst) => {
        loading.delete(c.id);
        if (!alive) { inst.dispose(); return; }
        scene.add(inst.pivot); inst.pivot.rotation.order = "YXZ";
        const poser = new HeroPoser(inst);
        const visual = VISUALS[c.hero as HeroId]({ inst, fxRoot, camera, world, noise });
        if (c.hero === "tecelao" && !c.boss) liftDark(inst);
        let aura: THREE.Group | undefined;
        if (c.boss || c.elite) { inst.pivot.scale.setScalar(c.scale ?? 1); aura = corruptBoss(inst, c.scale ?? 1); }
        const { tag, fill } = makeTag(c);
        // contorno de aliado atrás de paredes: cápsula azul leve, só aparece quando a linha de visão está bloqueada
        const sil = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, Math.max(0.2, c.height - 0.8), 4, 12), new THREE.MeshBasicMaterial({ color: "#2fc4ff", transparent: true, opacity: 0.34, depthTest: false, depthWrite: false }));
        sil.position.y = c.height / 2; sil.renderOrder = 998; sil.visible = false; inst.pivot.add(sil);
        views.set(c.id, { brain: new LocoBrain(), loco: newLoco(), id: c.id, hero: c.hero as HeroId, inst, poser, visual, tag, hpFill: fill, sil, aura });
      }).catch(() => loading.delete(c.id));
    };

    // ---------- tela ----------
    let bloom: SelectiveBloom | null = null; // bloco do brilho seletivo: só na qualidade padrão
    const fit = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); bloom?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    // marcadores do objetivo da Horda: anel no chão, preenchimento pelo progresso e uma coluna de luz
    const objMarks = [0, 1].map(() => {
      const g = new THREE.Group(); g.visible = false;
      const mk = (geo: THREE.BufferGeometry, color: number, op: number, add = true) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }));
      const ring = mk(new THREE.RingGeometry(0.94, 1, 48), 0xffffff, 0.9); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
      const fill = mk(new THREE.CircleGeometry(1, 40), 0xffffff, 0.35); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.05;
      const pillar = mk(new THREE.CylinderGeometry(1, 1, 36, 20, 1, true), 0xffffff, 0.16); pillar.position.y = 18;
      g.add(ring, fill, pillar); scene.add(g);
      return { g, ring, fill, pillar };
    });
    const objColor = { fountain: 0x2fc4ff, generators: 0xffc21a, tower: 0xff4057 } as const;
    const syncObj = (t: number) => {
      const o = match.obj;
      objMarks.forEach((mk, i) => {
        const n = o && !o.done ? o.nodes[i] : null;
        mk.g.visible = !!n;
        if (!n || !o) return;
        const col = o.failed ? 0x666666 : objColor[o.kind];
        for (const m of [mk.ring, mk.fill, mk.pillar]) (m.material as THREE.MeshBasicMaterial).color.setHex(col);
        const r = n.r;
        mk.g.position.set(n.x, 0, n.z); mk.ring.scale.set(r, r, r);
        const p = o.kind === "generators" ? n.pct : 1;
        mk.fill.scale.set(r * Math.max(0.001, p), r * Math.max(0.001, p), 1);
        mk.pillar.scale.set(r * 0.8, 1, r * 0.8); (mk.pillar.material as THREE.MeshBasicMaterial).opacity = 0.28 + 0.08 * Math.sin(t * 3);
        mk.pillar.visible = o.kind !== "fountain" || true;
      });
    };
    const proj = new THREE.Vector3();
    const toScreen = (x: number, y: number, z: number) => { proj.set(x, y, z).project(camera); return { x: (proj.x * 0.5 + 0.5) * el.clientWidth, y: (-proj.y * 0.5 + 0.5) * el.clientHeight, on: proj.z < 1 && proj.z > -1 }; };

    // ---------- controle externo (menu de pausa e automação) ----------
    let freezeUntil = 0;
    const api = {
      match, world, player,
      resume: () => { if (ended) return; setPausedBoth(false); lock(); },
      pause: () => { if (ended) return; setPausedBoth(true); if (document.pointerLockElement === canvas) document.exitPointerLock?.(); for (const k of down) down.delete(k); lmbDown = false; },
      // Qualidade de desempenho: resolução menor e sem sombra projetada (a passada de sombra é o que mais pesa no celular).
      setQualidade: (q: Qualidade) => {
        renderer.setPixelRatio(q === "performance" ? 0.75 : Math.min(window.devicePixelRatio, 1.5));
        scene.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight) (o as THREE.DirectionalLight).castShadow = q !== "performance"; });
        if (q === "performance") { bloom?.dispose(); bloom = null; }
        else if (!bloom) { try { bloom = new SelectiveBloom(renderer, scene, camera, el.clientWidth || 1, el.clientHeight || 1); } catch { bloom = null; } }
        fit();
      },
      setVolume: (v: number) => sfx.setVolume(v), setMuted: (m: boolean) => sfx.setMuted(m),
      press: (k: AbilityKey) => { pressedQ[k] = true; },
      hold: (k: string, on: boolean) => { if (on) down.add(k); else down.delete(k); },
      lmb: (on: boolean) => { if (on && !lmbDown) lmbPressed = true; lmbDown = on; },
      jump: (dbl = false) => { jumpPressed = true; if (dbl) doubleJump = true; },
      look: (y: number, p: number) => { yaw = y; pitch = p; },
      fillUlt: () => { player.ult = 100; },
      resetCd: () => { for (const k of ABS) player.cd[k] = 0; },
      finish: (r: "win" | "lose") => match.finish(r),
      skip: () => { if (match.phase === "countdown") match.phaseT = 0.02; },
      teleport: (x: number, z: number) => { player.pos.x = x; player.pos.z = z; },
      orbs: () => match.orbs.map((o) => ({ kind: o.kind, active: o.active, x: o.pos.x, y: o.pos.y, z: o.pos.z, amount: o.amount })),
      objMarks: () => objMarks.map((m) => [m.g.visible, m.g.position.x, m.g.position.z, m.fill.scale.x]),
      openOrbs: () => { for (const o of match.orbs) { o.active = true; o.readyAt = 0; } },
      wave: (n: number) => { match.wave = n - 1; match.hs.phase = "break"; match.hs.timer = 0.05; },
      hurtBoss: (pct: number) => { for (const c of world.combatants) if (c.boss && c.alive) c.hp = c.maxHp * pct; },
      state: () => ({ phase: match.phase, t: world.time, hp: player.hp, ult: player.ult, pos: { ...player.pos }, scores: { ...match.scores }, wave: match.wave, enemies: world.combatants.filter((c) => c.team !== player.team && c.alive).length }),
      perf: { fps: 0, min: 999, samples: [] as number[] },
    };
    ctl.current = api as unknown as typeof ctl.current;
    api.setQualidade(qualidadeInicial()); // a escolha (ou o padrão do aparelho) vale já na primeira imagem
    (window as unknown as { __arenaGame: typeof api }).__arenaGame = api;

    // ---------- laço ----------
    let lastSpecKey = "";
    let netWaitOn = !!netBoot && netBoot.role !== "host";
    let semSinalOn = false;
    let raf = 0, last = performance.now(), acc = 0, t = 0, frames = 0, fpsT = 0, hudT = 0, fov = 65, shake = 0, fovKick = 0, fovSpd = 0, camY = NaN, stepD = 0, wasGround = true, fallV = 0, camReach = 4.4, podiumT = 0, overT = 0, lastShot = 0;
    let wasCd: Record<string, number> = {}, prevPhase = match.phase, prevCount = 99, prevHp = player.hp, prevAlive = true, prevBanner = 0, introB = match.phase === "countdown" ? 1 : 0;
    const podiumGroup = new THREE.Group(); scene.add(podiumGroup);
    const zoneRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff4057", transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const zoneOut = new THREE.Mesh(new THREE.RingGeometry(1, 3, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff2040", transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    zoneRing.position.y = zoneOut.position.y = 0.08; zoneRing.visible = zoneOut.visible = false; scene.add(zoneRing, zoneOut);
    const beaconMeshes = Array.from({ length: 4 }, () => {
      const group = new THREE.Group(); const mat = new THREE.MeshBasicMaterial({ color: "#3dff8a", transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
      group.add(new THREE.Mesh(new THREE.CircleGeometry(1.5, 32).rotateX(-Math.PI / 2), mat));
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#3dff8a", side: THREE.DoubleSide }));
      const fill = new THREE.Mesh(new THREE.CircleGeometry(1.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.45, depthWrite: false }));
      fill.position.y = 0.01;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3, 8, 1, true), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false })); beam.position.y = 1.5;
      group.add(ring, fill, beam); group.visible = false; scene.add(group);
      return { group, mat, ring: ring as THREE.Mesh & { material: THREE.MeshBasicMaterial }, fill };
    });
    const mtags = Array.from({ length: 10 }, () => {
      const el = document.createElement("div"); el.className = "ar-tag"; el.dataset.team = "foe"; el.style.display = "none";
      const name = document.createElement("span"); const bar = document.createElement("i"); const fill = document.createElement("b"); bar.appendChild(fill); el.append(name, bar);
      tags.current?.appendChild(el); return { el, name, fill };
    });
    let podiumBuilt = false;
    const podiumSlots: { id: string; x: number; z: number; lx: number; rows: Summary["rows"][number]; won: boolean; nextAt: number }[] = [];
    /** Onde o pódio fica: centro, giro e largura. A câmera e a plataforma seguem isto (antes era fixo e caía dentro de paredes em alguns mapas). */
    const podiumSpot = { x: 0, z: 0, yaw: 0 };
    /** Procura um canto da arena com céu aberto em cima e visão livre da câmera até cada lugar do pódio (testa raios contra o cenário). */
    const findPodiumSpot = (n: number) => {
      const R = match.map.radius, half = (n * 2.2 + 1) / 2;
      const open = (x: number, y: number, z: number) => !world.rayEnd({ x, y: y + 9, z }, { x, y, z }).blocked;
      const score = (cx: number, cz: number, yaw: number) => {
        const sn = Math.sin(yaw), cs = Math.cos(yaw);
        const at = (lx: number, ly: number, lz: number) => ({ x: cx + lx * cs + lz * sn, y: ly, z: cz - lx * sn + lz * cs });
        if (!open(cx, 0.6, cz)) return -1;
        let ok = 0, tot = 0;
        for (const camX of [-1.2, 0, 1.2]) {
          const cam = at(camX, 1.7, 8.5);
          if (!open(cam.x, 1.7, cam.z)) return -1;
          for (let k = 0; k <= 4; k++) {
            const lx = -half + (2 * half * k) / 4;
            for (const ly of [0.6, 1.5]) { tot++; if (!world.rayEnd(cam, at(lx, ly, 0)).blocked) ok++; }
          }
        }
        for (const lx of [-half, half]) for (const lz of [-1.8, 1.8]) if (!open(at(lx, 0.5, lz).x, 0.5, at(lx, 0.5, lz).z)) return -1;
        return ok / tot;
      };
      let best = { x: 0, z: R * 0.5, yaw: 0, sc: score(0, R * 0.5, 0) };
      if (best.sc >= 1) return best;
      for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) for (let a = 0; a < 12; a++) for (let d = 0; d < 8; d++) {
        const ang = (a / 12) * Math.PI * 2, yaw = (d / 8) * Math.PI * 2;
        const cx = Math.sin(ang) * R * f, cz = Math.cos(ang) * R * f, sc = score(cx, cz, yaw);
        if (sc > best.sc) best = { x: cx, z: cz, yaw, sc };
        if (best.sc >= 1) return best;
      }
      return best;
    };
    const buildPodium = (s: Summary) => {
      const rows = [...s.rows].sort((a, b) => (b.mvp ? 1 : 0) - (a.mvp ? 1 : 0) || b.kills - a.kills || b.damage - a.damage).slice(0, 6);
      const mvp = rows.findIndex((r) => r.mvp);
      if (mvp > 0) { const [m] = rows.splice(mvp, 1); rows.splice(Math.floor(rows.length / 2), 0, m); }
      const myTeam = s.rows.find((r) => r.you)?.team;
      const spot = findPodiumSpot(rows.length); Object.assign(podiumSpot, { x: spot.x, z: spot.z, yaw: spot.yaw });
      const sn = Math.sin(spot.yaw), cs = Math.cos(spot.yaw);
      const plat = new THREE.Mesh(new THREE.BoxGeometry(rows.length * 2.2 + 1, 0.4, 3.6), new THREE.MeshStandardMaterial({ color: "#10131c", metalness: 0.6, roughness: 0.4 }));
      plat.position.set(spot.x, 0.2, spot.z); plat.rotation.y = spot.yaw; plat.receiveShadow = true; podiumGroup.add(plat);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(rows.length * 2.2 + 1, 0.06, 0.1), new THREE.MeshBasicMaterial({ color: "#ffc21a" })); edge.position.set(spot.x + 1.8 * sn, 0.43, spot.z + 1.8 * cs); edge.rotation.y = spot.yaw; podiumGroup.add(edge);
      // x, z de cada lugar já em coordenadas do mundo (giradas pelo ângulo do pódio)
      rows.forEach((r, i) => { const lx = (i - (rows.length - 1) / 2) * 2.2, lz = r.mvp ? 0.5 : 0; podiumSlots.push({ id: r.id, x: spot.x + lx * cs + lz * sn, z: spot.z - lx * sn + lz * cs, lx, rows: r, won: r.mvp || (s.result === "win" ? r.team === myTeam : s.result === "lose" ? r.team !== myTeam : false), nextAt: 0 }); });
      for (const c of world.combatants) { const v = views.get(c.id); if (v && !podiumSlots.some((p) => p.id === c.id)) v.inst.pivot.visible = false; }
      for (const m of dummyMeshes.values()) m.visible = false;
      tags.current?.replaceChildren();
      arena.setPedestalsVisible(false);
      // luz dramática: refletor quente de cima e contraluz azul atrás do pódio (a luz do dia deixava a foto final chata)
      const foco = new THREE.SpotLight(0xffe2a8, 320, 40, 0.62, 0.55, 1.2); foco.position.set(spot.x + sn * 2.5, 9, spot.z + cs * 2.5); foco.target.position.set(spot.x, 1, spot.z);
      const contra = new THREE.SpotLight(0x2f7bff, 200, 40, 0.7, 0.6, 1.2); contra.position.set(spot.x - sn * 6, 5, spot.z - cs * 6); contra.target.position.set(spot.x, 1.2, spot.z);
      podiumGroup.add(foco, foco.target, contra, contra.target);
      podiumBuilt = true;
    };

    // A simulação roda a 60 Hz fixos e a tela a 60/120/144 Hz: sem interpolar, alguns quadros repetem a posição e outros pulam dois passos (a "travada").
    const prevPos = new Map<string, { x: number; y: number; z: number }>();
    let alpha = 1;
    const rp = (c: Combatant) => {
      const q = prevPos.get(c.id);
      if (!q) return c.pos;
      const dx = c.pos.x - q.x, dy = c.pos.y - q.y, dz = c.pos.z - q.z;
      if (dx * dx + dy * dy + dz * dz > 9) return c.pos; // teleporte (renascer, investida longa): não arrasta pelo caminho
      return { x: q.x + dx * alpha, y: q.y + dy * alpha, z: q.z + dz * alpha };
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!paused) t += dt;
      const real = readPad();
      setPad((p) => (p === real.connected ? p : real.connected));
      // toque: mira assistida e tiro automático puxam a mira para o inimigo mais próximo do centro
      let autoFire = false;
      if (touch.active && !paused && !ended && player.alive) {
        const s = 0.0034 * state.current.sens;
        yaw -= touch.lookDX * s; pitch = clamp(pitch - touch.lookDY * s * (prefs.invertirY ? -1 : 1), -1.1, 1.1); touch.lookDX = touch.lookDY = 0;
        const eye = { x: player.pos.x, y: player.pos.y + 1.55, z: player.pos.z };
        const pts: { x: number; y: number; z: number }[] = [];
        for (const c of world.combatants) if (c.alive && c.team !== player.team) pts.push({ x: c.pos.x, y: c.pos.y + c.height * 0.62, z: c.pos.z });
        const rate = touch.fire ? 9 : 1.6, a = assistAim(yaw, pitch, eye, pts, touch.assist ? 1 - Math.exp(-dt * rate) : 0, touch.fire ? 0.24 : 0.16, 34);
        yaw = a.yaw; pitch = clamp(a.pitch, -1.1, 1.1); autoFire = touch.autoFire && a.onTarget;
      }
      const pd: PadState = touch.active
        ? { ...EMPTY_PAD, connected: true, moveX: touch.moveX, moveY: touch.moveY, fire: touch.fire || autoFire, jump: touch.jump, Q: touch.Q, E: touch.E, SHIFT: touch.SHIFT, V: touch.V, R: touch.R, RMB: touch.RMB }
        : real;

      // pausa pelo controle
      if (pd.pause && !padPrev.pause && !ended) { if (paused) api.resume(); else api.pause(); }
      for (const c of world.combatants) if (!views.has(c.id) && !loading.has(c.id) && (!ended || podiumBuilt === false)) ensureView(c);

      if ((!paused || online) && !ended) {
        if (pd.connected) {
          const s = 2.6 * state.current.sens * dt;
          yaw -= pd.lookX * s; pitch = clamp(pitch - pd.lookY * s * 0.8, -1.1, 1.1);
          if (pd.jump && !padPrev.jump) { jumpPressed = true; const n = performance.now(); if (n - lastJump < 280) doubleJump = true; lastJump = n; }
          for (const k of ["Q", "E", "SHIFT", "V", "R", "RMB"] as const) if (pd[k] && !padPrev[k]) pressedQ[k] = true;
          if (pd.fire && !padPrev.fire) lmbPressed = true;
        }
        padPrev = { jump: pd.jump, fire: pd.fire, pause: pd.pause, Q: pd.Q, E: pd.E, SHIFT: pd.SHIFT, V: pd.V, R: pd.R, RMB: pd.RMB };
        acc += dt;
        while (acc >= world.dt) {
          acc -= world.dt;
          if (performance.now() < freezeUntil) continue; // hitstop global: congela a simulação por alguns milissegundos
          if (!online || gnet!.role === "host") for (const c of world.combatants) { let q = prevPos.get(c.id); if (!q) { q = { x: 0, y: 0, z: 0 }; prevPos.set(c.id, q); } q.x = c.pos.x; q.y = c.pos.y; q.z = c.pos.z; }
          const fwd = flat(yawDir(yaw)); const right = { x: -fwd.z, y: 0, z: fwd.x };
          const B = state.current.binds;
          const f = (isHeld(B, "forward", down) ? 1 : 0) - (isHeld(B, "back", down) ? 1 : 0) - (pd.connected ? pd.moveY : 0);
          const r = (isHeld(B, "right", down) ? 1 : 0) - (isHeld(B, "left", down) ? 1 : 0) + (pd.connected ? pd.moveX : 0);
          const m = Math.max(1, Math.hypot(f, r));
          input.move.x = (fwd.x * f + right.x * r) / m; input.move.z = (fwd.z * f + right.z * r) / m;
          const cp = Math.cos(pitch);
          input.aim = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
          input.jump = isHeld(B, "jump", down) || pd.jump; input.jumpPressed = jumpPressed; input.doubleJump = doubleJump;
          input.lmb = lmbDown || pd.fire; input.lmbPressed = lmbPressed;
          input.pressed = { ...pressedQ };
          input.held = { Q: isHeld(B, "Q", down) || pd.Q, E: isHeld(B, "E", down) || pd.E, SHIFT: isHeld(B, "SHIFT", down) || pd.SHIFT, V: isHeld(B, "V", down) || pd.V, R: isHeld(B, "R", down) || pd.R, RMB: rmbDown || pd.RMB };
          jumpPressed = false; doubleJump = false; lmbPressed = false; for (const k of Object.keys(pressedQ)) delete pressedQ[k as AbilityKey];
          const frameInput: Input = { ...input, move: { ...input.move }, aim: { ...input.aim }, pressed: { ...input.pressed }, held: { ...input.held } };
          // menu Esc aberto: online a partida não para; o corpo só fica parado
          if (paused) { frameInput.move = { x: 0, z: 0 }; frameInput.jump = frameInput.jumpPressed = frameInput.doubleJump = frameInput.lmb = frameInput.lmbPressed = false; frameInput.pressed = {}; frameInput.held = {}; }
          if (gnet) gnet.tick(frameInput);
          else {
            match.step(frameInput);
            const hs = match.consumeHitstop();
            if (hs > 0) freezeUntil = performance.now() + hs;
          }
        }
        alpha = clamp(acc / world.dt, 0, 1);
      }
      if (!paused) {
        const corpos: Corpo[] = [];
        for (const c of world.combatants) if (!c.cls && c.hero !== "dummy") corpos.push({ id: c.id, hero: c.hero, team: c.team, x: c.pos.x, z: c.pos.z, hp: c.hp, maxHp: c.maxHp, alive: c.alive });
        // o registro de dano só existe onde a simulação roda (solo e anfitrião); no convidado a repetição mostra posições e vida, sem atribuir golpes
        let golpes: Golpe[] | undefined;
        if (world.damageLog.length) {
          // o último golpe pode ter sido bem maior que a vida que restava: conta só o que de fato tirou
          let resta = hpAntes;
          golpes = world.damageLog.filter((d) => d.target === player.id && d.amount > 0).map((d) => { const dano = Math.min(d.amount, Math.max(0, resta)); resta -= dano; return { t: world.time, de: d.source, dano }; }).filter((g) => g.dano > 0);
          world.damageLog.length = 0;
        }
        hpAntes = player.hp;
        gravador.amostrar(world.time, corpos, golpes);
        if (estavaVivo && !player.alive && match.phase !== "over") {
          const r = gravador.congelar(player.id, nomes());
          if (r) { let mapa: Pick<MiniData, "radius" | "terrain" | "point"> | null = null; try { const d = miniData(match); mapa = { radius: d.radius, terrain: d.terrain, point: d.point }; } catch { mapa = null; } setMorte({ rep: r, mapa, fechada: false }); }
        } else if (!estavaVivo && player.alive) setMorte(null);
        estavaVivo = player.alive;
      }

      if (gnet) {
        gnet.frame(now / 1000, dt);
        if (netBoot?.role === "spectator" && onBodyRef.current && world.combatants.some((c) => c.id === netBoot.myId)) onBodyRef.current();
        if (gnet.ready && netWaitOn) { netWaitOn = false; setNetWait(false); }
        // anfitrião calado por mais de 4 s: avisa em vez de deixar a tela congelada sem explicação
        const calado = gnet.ready ? gnet.silencio() > 4 : false;
        if (calado !== semSinalOn) { semSinalOn = calado; setSemSinal(calado); }
      }
      const events = match.drainFx();
      const ui = match.drainUi();

      // sons e tremor a partir do estado
      if (!paused) {
        for (const k of ABS) { const was = wasCd[k] ?? 0; if (was <= 0 && player.cd[k] > 0 && k !== "R") sfx.ability(k); }
        if (player.ult < wasCd.ult && wasCd.ult >= 100) { sfx.ability("R"); shake = Math.max(shake, 0.5); }
        wasCd = { ...player.cd, ult: player.ult };
        if (player.hp < prevHp - 0.5) { sfx.hurt(); vibrar("dano"); shake = Math.max(shake, Math.min(0.5, (prevHp - player.hp) / 80)); }
        prevHp = player.hp;
        // quem (re)nasce volta a olhar para o centro: a simulação já vira o corpo, mas o ângulo da câmera é local e ficaria apontando para a parede
        if (player.alive !== prevAlive) { if (!player.alive) sfx.death(); else if (!specActive) { yaw = player.yaw; pitch = -0.12; } prevAlive = player.alive; }
        const snapPhase = match.phase;
        if (snapPhase === "countdown") { const c = Math.ceil(match.phaseT); if (c !== prevCount) { prevCount = c; if (c > 0) sfx.countdown(false); } }
        if (prevPhase === "countdown" && snapPhase === "live") sfx.countdown(true);
        if (netBoot?.role === "host" && (snapPhase === "live" || snapPhase === "suddenDeath") !== (prevPhase === "live" || prevPhase === "suddenDeath")) onRoundRef.current?.(snapPhase === "live" || snapPhase === "suddenDeath");
        if (snapPhase === "countdown" && prevPhase !== "countdown") { yaw = player.yaw; pitch = -0.12; introB = 1; }
        prevPhase = snapPhase;
        if (input.lmb && player.alive && match.phase !== "countdown" && performance.now() - lastShot > 260) { lastShot = performance.now(); sfx.shot(match.hero); }
        // passos por piso e pouso (só o jogador local): a cada ~2 m andados; mais curto correndo
        if (player.alive && !paused) {
          const sp = Math.hypot(player.vel.x, player.vel.z);
          if (player.grounded && sp > 2.5) {
            stepD += sp * dt;
            const stride = sp > 9 ? 2.6 : 1.9;
            if (stepD >= stride) {
              stepD = 0;
              const nearFountain = match.map.id === "santuario" && Math.hypot(player.pos.x, player.pos.z) < 4;
              sfx.step(nearFountain ? "agua" : player.pos.y > 0.5 ? "madeira" : "pedra", Math.min(3, sp / 4));
            }
          } else if (!player.grounded) { fallV = Math.max(fallV, -player.vel.y); }
          if (player.grounded && !wasGround && fallV > 5) { sfx.land(fallV); shake = Math.max(shake, Math.min(0.3, fallV / 40)); fovKick = Math.max(fovKick, -2); if (prefs.efeitosCamera) poeira.spawn(player.pos.x, player.pos.y, player.pos.z, Math.min(1, fallV / 22)); }
          if (prefs.efeitosCamera && !player.grounded && wasGround && player.vel.y > 3) poeira.spawn(player.pos.x, player.pos.y, player.pos.z, 0.15);
          if (player.grounded) fallV = 0;
          wasGround = player.grounded;
        }
        for (const e of events) {
          if (e.kind === "hit" && e.owner === player.id) { const amt = e.data.amount as number; sfx.hit(amt >= 45); vibrar("acerto"); if (amt >= 45) { shake = Math.max(shake, Math.min(0.3, amt / 220)); fovKick = Math.max(fovKick, Math.min(3, amt / 40)); } }
          else if (e.kind === "bastiao_bounce" && e.owner === player.id) { sfx.hit(true); sfx.parry(); shake = Math.max(shake, 0.12); }
          else if (e.kind === "orb" && e.owner === player.id) sfx.orb();
          else if (e.kind === "death") { const by = e.data.by === player.id; if (by) { sfx.kill(); vibrar("abate"); } }
          else if (e.kind === "hitstop") { shake = Math.max(shake, 0.4); sfx.boom(); }
          else if (e.kind === "bastiao_parry" && e.owner === player.id) sfx.parry();
          else if (e.kind === "boss_warn") { const c = e.data.center as { x: number; z: number }; addWarn(c.x, c.z, e.data.radius as number, e.data.duration as number); }
          else if (e.kind === "boss_strike") {
            const c = e.data.center as { x: number; z: number }, r = e.data.radius as number;
            addBlast(c.x, c.z, r);
            const d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z); if (d < 14) { shake = Math.max(shake, 0.4 * (1 - d / 14)); sfx.boom(); }
          }
          else if (e.kind === "boss_fury") { const bv = views.get(e.owner); if (bv && !bv.fury) { bv.fury = furyBoss(bv.inst); shake = Math.max(shake, 0.5); } }
        }
      }

      // avisos de chão e ondas de choque dos golpes de chefe: só transform e opacidade
      for (let i = warns.length - 1; i >= 0; i--) {
        const wn = warns[i]; wn.t += dt; const k = Math.min(1, wn.t / wn.dur);
        if (wn.blast) { wn.mesh.scale.setScalar(wn.r * (1 + k * 0.35)); (wn.fill.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k); (wn.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k); }
        else { wn.mesh.scale.setScalar(wn.r); (wn.fill.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.38 * k * k; (wn.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * Math.sin(wn.t * 18) * Math.sin(wn.t * 18); }
        if (wn.t >= wn.dur) { fxRoot.remove(wn.mesh); wn.mesh.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); warns.splice(i, 1); }
      }

      // quem a câmera acompanha: eu, ou (espectador) outro jogador / câmera livre
      const meC = match.me;
      const isSpecRole = netBoot?.role === "spectator";
      // morto sem renascer: online sempre espectra; offline só onde há aliados vivos para acompanhar (Horda e 2v2)
      const dead = (!!gnet || cfg.mode === "horda" || cfg.mode === "arena2v2") && !isSpecRole && !meC.alive && !match.respawning(meC.id) && match.phase !== "over";
      specActive = (isSpecRole || dead) && !ended;
      let viewed: Combatant = player;
      if (specActive) {
        const meId = isSpecRole ? "" : meC.id;
        const all = world.combatants.filter((c) => c.alive && c.hero !== "dummy" && !c.cls && c.id !== meId);
        const allies = all.filter((c) => c.team === meC.team && meC.team !== "solo");
        specList = isSpecRole || !allies.length ? all : allies;
        if (!followId || !specList.some((c) => c.id === followId)) followId = specList[0]?.id ?? null;
        const f = specList.find((c) => c.id === followId);
        if (f && !(isSpecRole && freeCam)) viewed = f;
        if (match.replica && f && match.player !== f) match.setLocal(f.id);
      } else {
        specList = []; followId = null;
        if (match.replica && !isSpecRole && match.player !== meC) match.setLocal(meC.id);
      }
      const specKey = specActive ? (isSpecRole && freeCam ? "livre" : `jogador:${match.nameOf(viewed.id)}`) : "";
      if (specKey !== lastSpecKey) { lastSpecKey = specKey; setSpec(specActive ? { nome: isSpecRole && freeCam ? "" : match.nameOf(viewed.id), modo: isSpecRole && freeCam ? "livre" : "jogador", papel: isSpecRole ? "espectador" : "morto" } : null); }

      // visuais dos combatantes
      const hide = new Set(views.keys());
      for (const c of world.combatants) {
        let v = views.get(c.id);
        if (v && c.hero !== "dummy" && v.hero !== c.hero) { v.tag.remove(); v.visual.dispose(); v.sil?.geometry.dispose(); disposeAura(v.aura); (v.sil?.material as THREE.Material | undefined)?.dispose(); scene.remove(v.inst.pivot); v.inst.dispose(); views.delete(c.id); v = undefined; }
        if (c.cls) continue;
        if (c.hero === "dummy") {
          const m = dummyMeshes.get(c.id); if (!m) continue;
          m.visible = c.alive && !ended; m.position.set(c.pos.x, c.pos.y + c.height / 2, c.pos.z);
          const ud = m.userData as { tag: HTMLDivElement; fill: HTMLElement; st: HTMLElement; last: string };
          const info = match.dummyInfo(c.id);
          const txt = info ? `Dano ${info.total} · DPS ${info.dps}` : "";
          if (txt !== ud.last) { ud.last = txt; ud.st.textContent = txt; }
          const sp = toScreen(c.pos.x, c.pos.y + c.height + 0.5, c.pos.z);
          ud.tag.style.display = c.alive && sp.on && !ended ? "" : "none"; ud.tag.style.transform = `translate(${sp.x}px,${sp.y}px) translate(-50%,-100%)`; ud.fill.style.transform = `scaleX(${clamp(c.hp / c.maxHp, 0, 1)})`;
          continue;
        }
        if (!v) continue;
        hide.delete(c.id);
        const showBody = c.alive || ended;
        v.inst.pivot.visible = showBody;
        if (!showBody) { v.tag.style.display = "none"; continue; }
        if (!ended) {
          const rc = rp(c); v.inst.pivot.position.set(rc.x, rc.y, rc.z);
          const p = v.visual.pose?.(c, t, dt) ?? null;
          const base = p ?? locoPose(c, t);
          const { pitch: pp = 0, roll = 0, spin = 0, flip = 0, ...spec } = base;
          const lo = stepLoco(v.loco, c, dt); // diagonal, pulo e pouso (só visual)
          applyLoco(spec as Spec, v.loco, c);
          // animações do Mixamo: máquina de estados (base) + sobreposição de ataque (tronco e braços); sem elas vale a pose procedural
          const an = v.inst.anim, special = isSpecial(c);
          if (an) {
            for (const e of events) if (e.owner === c.id) v.brain.onEvent(an, c.hero, e.kind, t);
            v.brain.update(an, c, v.loco, dt, t, special, world.inputOf(c.id)?.aim.y ?? 0);
          }
          const yawOff = an && !special ? v.brain.yawOffset : c.grounded && !special ? lo.yawOffset : 0;
          v.inst.pivot.rotation.set(pp + flip, c.yaw + Math.PI + spin + yawOff, roll + (an && !special ? v.brain.roll : 0));
          v.poser.pose(spec as PoseSpec, dt, Math.sin(t * 1.7));
          if (!paused) v.visual.update(c, events, dt, t);
        }
        if (v.aura) pulseAura(v.aura, t);
        if (v.sil) {
          let show = false;
          if (!ended && c.alive && c !== viewed && c.team !== "solo" && c.team === viewed.team) {
            const r = world.rayEnd({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, { x: c.pos.x, y: c.pos.y + c.height * 0.55, z: c.pos.z });
            show = r.blocked;
          }
          v.sil.visible = show;
        }
        if (c === viewed) { v.tag.style.display = "none"; continue; }
        const sp = toScreen(c.pos.x, c.pos.y + c.height + 0.45, c.pos.z);
        const near = Math.hypot(c.pos.x - viewed.pos.x, c.pos.z - viewed.pos.z) < 70;
        v.tag.style.display = sp.on && near && !ended ? "" : "none";
        v.tag.style.transform = `translate(${sp.x}px,${sp.y}px) translate(-50%,-100%)`;
        v.hpFill.style.transform = `scaleX(${clamp(c.hp / c.maxHp, 0, 1)})`;
      }
      // remove visuais de combatantes que saíram da simulação (corpos antigos da horda)
      for (const id2 of hide) { const v = views.get(id2); if (!v) continue; v.tag.remove(); v.visual.dispose(); v.sil?.geometry.dispose(); disposeAura(v.aura); (v.sil?.material as THREE.Material | undefined)?.dispose(); scene.remove(v.inst.pivot); v.inst.dispose(); views.delete(id2); }
      for (const [id2, m] of dummyMeshes) if (!world.combatants.some((c) => c.id === id2)) { (m.userData as { tag: HTMLDivElement }).tag.remove(); scene.remove(m); dummyMeshes.delete(id2); }

      // orbes e ponto
      if (!ended) { arena.syncPedestals(match.orbs, world.time, dt); syncObj(world.time); arena.setPortals(match.waveSpawn); }
      if (!ended) minions.update(world.combatants, t, world.time); else minions.update([], t, world.time);
      // inimigos comuns da Horda: etiquetas de vida só nos 10 mais próximos
      const near = ended ? [] : world.combatants.filter((c) => c.cls && c.alive).map((c) => ({ c, d: Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) })).sort((a, b) => a.d - b.d).slice(0, mtags.length);
      mtags.forEach((mt, i) => {
        const n = near[i];
        if (!n) { mt.el.style.display = "none"; return; }
        const sp = toScreen(n.c.pos.x, n.c.pos.y + n.c.height + 0.4, n.c.pos.z);
        mt.el.style.display = sp.on ? "" : "none";
        mt.el.style.transform = `translate(${sp.x}px,${sp.y}px) translate(-50%,-100%)`;
        mt.fill.style.transform = `scaleX(${clamp(n.c.hp / n.c.maxHp, 0, 1)})`;
        const nm = match.nameOf(n.c.id); if (mt.name.textContent !== nm) mt.name.textContent = nm;
      });
      // anel da Morte Súbita
      const zr = match.zoneRadius;
      zoneRing.visible = zoneOut.visible = zr !== null && !ended;
      if (zr !== null) { zoneRing.scale.set(zr, 1, zr); zoneOut.scale.set(zr, 1, zr); (zoneRing.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 6) * 0.25; }
      // sinalizadores de revive (Arena 2v2)
      beaconMeshes.forEach((b, i) => {
        const bc = match.beacons[i];
        b.group.visible = !!bc && !ended;
        if (!bc) return;
        const mine = bc.team === player.team;
        b.group.position.set(bc.pos.x, 0.06, bc.pos.z);
        b.mat.color.set(mine ? "#3dff8a" : "#ff4057"); b.ring.material.color.set(mine ? "#3dff8a" : "#ff4057");
        b.fill.scale.setScalar(Math.max(0.001, bc.progress / 2.5));
        b.group.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
      });
      const pt = arena.point; const pmode = cfg.mode === "dominacao";
      pt.ring.visible = pt.fill.visible = pmode;
      if (pmode) {
        const c = match.snapshot().control; const col = c?.contested ? "#ffc21a" : c?.team === "a" ? "#2fc4ff" : c?.team === "b" ? "#ff4057" : "#ffffff";
        pt.mat.color.set(col); pt.fillMat.color.set(col); pt.fillMat.opacity = 0.1 + (c?.progress ?? 0) * 0.18;
      }

      for (const v of views.values()) if (v.fury) { const k = 1.1 + 0.55 * Math.sin(t * 7); for (const m of v.fury) m.emissiveIntensity = k; }

      // câmera
      const kfov = viewed.alive && viewed.hero !== "dummy" ? (KITS[viewed.hero as HeroId]?.fov?.(viewed) ?? 65) : 65;
      fov += (kfov + prefs.campoDeVisao - fov) * (1 - Math.exp(-8 * dt)); fovKick -= fovKick * Math.min(1, dt * 9);
      shake = Math.max(0, shake - dt * 1.6);
      poeira.update(dt);
      // o campo de visão abre um pouco com a velocidade (corrida rápida, voo): dá sensação de ganho sem mexer na mira
      fovSpd += ((prefs.efeitosCamera ? Math.min(4, Math.max(0, Math.hypot(viewed.vel.x, viewed.vel.z) - 8) * 0.4) : 0) - fovSpd) * (1 - Math.exp(-4 * dt));
      if (!ended) {
        if (Math.abs(camera.fov - (fov + fovKick + fovSpd)) > 0.01) { camera.fov = fov + fovKick + fovSpd; camera.updateProjectionMatrix(); }
        if (specActive && viewed !== player) { yaw = viewed.yaw; pitch = -0.12; }
        const cp = Math.cos(pitch);
        const fwdA = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
        const fl = flat(yawDir(yaw)); const rt = { x: -fl.z, z: fl.x };
        const rpl = rp(viewed);
        // degraus de escada levantam o corpo de 0,49 em 0,49; a câmera sobe suave em vez de dar trancos (queda e pulo seguem direto)
        const rawY = rpl.y + 1.6;
        camY = !viewed.grounded || !Number.isFinite(camY) || Math.abs(rawY - camY) > 0.9 ? rawY : camY + (rawY - camY) * (1 - Math.exp(-16 * dt));
        const head = { x: rpl.x, y: camY, z: rpl.z };
        const sh = prefs.efeitosCamera ? shake * shake * 0.35 : 0;
        // colisão: o ombro e a câmera nunca passam de parede, laje ou pilar; encurta na hora e volta devagar
        const hv = { x: head.x, y: head.y, z: head.z };
        const sho = world.rayEnd(hv, { x: head.x + rt.x * 0.8, y: head.y, z: head.z + rt.z * 0.8 });
        const px = sho.blocked ? sho.end.x - rt.x * 0.15 : sho.end.x, pz = sho.blocked ? sho.end.z - rt.z * 0.15 : sho.end.z;
        const want = { x: head.x - fwdA.x * 4.4 + rt.x * 0.8, y: Math.max(0.4, head.y - fwdA.y * 4.4 + 0.2), z: head.z - fwdA.z * 4.4 + rt.z * 0.8 };
        const pv = { x: px, y: head.y, z: pz };
        const arm = world.rayEnd(pv, want);
        const full = Math.hypot(want.x - pv.x, want.y - pv.y, want.z - pv.z) || 1;
        let reach = arm.blocked ? Math.max(0.6, Math.hypot(arm.end.x - pv.x, arm.end.y - pv.y, arm.end.z - pv.z) - 0.35) : full;
        reach = Math.min(reach, full);
        camReach = reach < camReach ? reach : camReach + (reach - camReach) * (1 - Math.exp(-6 * dt));
        const kk = camReach / full;
        camera.position.set(pv.x + (want.x - pv.x) * kk + (Math.random() - 0.5) * sh, pv.y + (want.y - pv.y) * kk + (Math.random() - 0.5) * sh, pv.z + (want.z - pv.z) * kk + (Math.random() - 0.5) * sh);
        const look = { x: head.x + fwdA.x * 14 + rt.x * 0.8, y: head.y + fwdA.y * 14, z: head.z + fwdA.z * 14 + rt.z * 0.8 };
        // abertura: durante a contagem a câmera orbita o herói (de frente na diagonal até as costas) e encaixa na câmera normal por amortecimento
        const introOn = prefs.efeitosCamera && !paused && match.phase === "countdown" && viewed === player && !specActive;
        const el = RULES.countdown - match.phaseT;
        introB = THREE.MathUtils.damp(introB, introOn && el < INTRO_ENCAIXE ? 1 : 0, 6, dt);
        if (introB > 0.003) {
          const o = { x: rpl.x, y: rpl.y + 1.1, z: rpl.z };
          const u = clamp(el / INTRO_ORBITA, 0, 1), e = u * u * (3 - 2 * u);
          const ang = 0.55 + e * (Math.PI - 0.55), R = 9 - 4.6 * e, H = 3.8 - 1.8 * e;
          const fw = flat(yawDir(yaw));
          const want2 = { x: o.x + (fw.x * Math.cos(ang) - fw.z * Math.sin(ang)) * R, y: o.y + H, z: o.z + (fw.x * Math.sin(ang) + fw.z * Math.cos(ang)) * R };
          const hit = world.rayEnd(o, want2);
          const ip = hit.blocked ? { x: o.x + (hit.end.x - o.x) * 0.92, y: o.y + (hit.end.y - o.y) * 0.92, z: o.z + (hit.end.z - o.z) * 0.92 } : want2;
          const w3 = e * e * e;
          const il = { x: o.x + (look.x - o.x) * w3, y: o.y + (look.y - o.y) * w3, z: o.z + (look.z - o.z) * w3 };
          camera.position.x += (ip.x - camera.position.x) * introB; camera.position.y += (ip.y - camera.position.y) * introB; camera.position.z += (ip.z - camera.position.z) * introB;
          look.x += (il.x - look.x) * introB; look.y += (il.y - look.y) * introB; look.z += (il.z - look.z) * introB;
        }
        camera.lookAt(look.x, look.y, look.z);
        if (specActive && isSpecRole && freeCam) {
          // câmera livre aérea: WASD + mouse, Shift acelera
          const B = state.current.binds, sp = (down.has("ShiftLeft") ? 34 : 15) * dt;
          const f = (isHeld(B, "forward", down) ? 1 : 0) - (isHeld(B, "back", down) ? 1 : 0), r = (isHeld(B, "right", down) ? 1 : 0) - (isHeld(B, "left", down) ? 1 : 0);
          fc.x += (fwdA.x * f + rt.x * r) * sp; fc.y = Math.max(1.5, fc.y + fwdA.y * f * sp); fc.z += (fwdA.z * f + rt.z * r) * sp;
          camera.position.set(fc.x, fc.y, fc.z); camera.lookAt(fc.x + fwdA.x * 10, fc.y + fwdA.y * 10, fc.z + fwdA.z * 10);
        }
      }

      // fim de partida: depois de 2,6 s mostra o pódio
      if (match.phase === "over") {
        if (!ended) { ended = true; overT = 0; document.exitPointerLock?.(); if (match.result === "win") sfx.victory(); else sfx.defeat(); }
        overT += dt;
        if (overT > 2.6 && !summaryShown) {
          summaryShown = true; const s = match.summary();
          if (cfg.mode !== "treino") { const me = s.rows.find((r) => r.id === match.me.id); if (me) void registrarPartida({ venceu: s.result === "win", abates: me.kills, mortes: me.deaths, onda: s.wave ?? 0 }); } // perfil público; só com conta
          if (cfg.mode === "horda") { const r = nextRecord(loadRecord(), s.wave ?? 0, s.kills ?? 0); saveRecord(r.record); s.record = { ...r.record, newWave: r.newWave, newKills: r.newKills }; }
          buildPodium(s); setSummary(s); setCorte((k) => k + 1);
        }
      }
      if (podiumBuilt) {
        podiumT += dt;
        const { x: px, z: pz, yaw: py } = podiumSpot, psn = Math.sin(py), pcs = Math.cos(py);
        camera.fov = 38; camera.updateProjectionMatrix();
        const orbit = Math.sin(podiumT * 0.35) * 0.9;
        camera.position.set(px + orbit * pcs + 8.5 * psn, 1.7, pz - orbit * psn + 8.5 * pcs); camera.lookAt(px, 1.15, pz);
        for (const slot of podiumSlots) {
          const v = views.get(slot.id); if (!v) continue;
          const c = world.combatants.find((x) => x.id === slot.id)!; c.vel = { x: 0, y: 0, z: 0 }; c.grounded = true;
          v.inst.pivot.visible = true; v.inst.pivot.position.set(slot.x, 0.4 + (slot.rows.mvp ? 0.0 : 0), slot.z);
          const base = locoPose(c, t); const { pitch: pp = 0, roll = 0, spin = 0, flip = 0, ...spec } = base;
          v.inst.pivot.rotation.set(0, py + (-slot.lx * 0.06), 0);
          void pp; void roll; void spin; void flip;
          // vencedores comemoram com o clipe de vitória do herói (repete de tempos em tempos); quem perdeu fica de cabeça baixa
          const pan = v.inst.anim;
          if (pan) {
            pan.setMaster(1); pan.setArms(0);
            if (slot.nextAt === 0) { pan.setBase(slot.won ? "combat_idle" : pan.has("defeat") ? "defeat" : "idle", { fade: 0.2 }); }
            if (t >= slot.nextAt) { if (slot.won) pan.playOver("victory", { mask: "all", fadeIn: 0.25, fadeOut: 0.4 }); slot.nextAt = t + (slot.won ? 4.5 + (slot.lx + 5) * 0.3 : 99); }
          }
          v.poser.pose(spec as PoseSpec, dt, Math.sin(t * 1.7));
          v.inst.pivot.rotation.y = py - slot.lx * 0.05;
        }
      }

      arena.update(dt, t);
      const co = (window as unknown as { __arenaCam?: number[] }).__arenaCam; // gancho de inspeção: câmera livre para capturas
      if (co) { camera.position.set(co[0], co[1], co[2]); camera.lookAt(co[3], co[4], co[5]); }
      // rótulo do item sob a mira: só nome e uma linha, direto no DOM (sem estado a cada quadro)
      if (tipEl.current) {
        let hit: Orb | null = null, best = 0.992;
        if (!ended) {
          camera.getWorldDirection(tipDir);
          for (const o of match.orbs) {
            if (!o.active || !ORB_TIP[o.kind]) continue;
            tipV.set(o.pos.x - camera.position.x, o.pos.y + 0.9 - camera.position.y, o.pos.z - camera.position.z);
            const d = tipV.length(); if (d > 38 || d < 0.5) continue;
            const dot = tipV.dot(tipDir) / d;
            if (dot > best) {
              const re = world.rayEnd({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, { x: o.pos.x, y: o.pos.y + 0.9, z: o.pos.z });
              if (!re.blocked || Math.hypot(re.end.x - o.pos.x, re.end.z - o.pos.z) < 1.2) { best = dot; hit = o; } // parede no meio esconde o rótulo
            }
          }
        }
        const t = hit ? ORB_TIP[hit.kind] : null, key = t ? `${t.nome}|${hit!.amount}` : "";
        if (tipEl.current.dataset.k !== key) {
          tipEl.current.dataset.k = key; tipEl.current.hidden = !t;
          if (t) tipEl.current.innerHTML = `<b>${t.nome}</b><span>${t.desc(hit!.amount)}</span>`;
        }
      }
      if (bloom) bloom.render(); else renderer.render(scene, camera);

      frames++; fpsT += dt; hudT += dt;
      if (fpsT >= 0.5) {
        const fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
        api.perf.fps = fps; api.perf.samples.push(fps); if (api.perf.samples.length > 600) api.perf.samples.shift(); api.perf.min = Math.min(api.perf.min, fps);
        if (fpsEl.current) fpsEl.current.textContent = gnet ? `${fps} FPS · ${gnet.label()}` : `${fps} FPS`;
      }
      // interface a ~15 Hz ou quando há eventos
      const dirty = ui.banners.length || ui.alerts.length || ui.pops.length;
      if (hudT >= 1 / 15 || dirty) {
        hudT = 0;
        if (!paused) setSnap(match.snapshot());
        if (ui.banners.length) { setBanners((b) => [...b, ...ui.banners].slice(-3)); sfx.banner(); prevBanner = now; }
        if (ui.alerts.length) setAlerts((a) => [...a, ...ui.alerts].slice(-4));
        if (ui.pops.length) {
          const add: Pop[] = ui.pops.map((p) => { const s = toScreen(p.at.x, p.at.y + 1.7, p.at.z); return { id: p.id, amount: Math.round(p.amount), kill: p.kill, kind: p.kind, x: s.x + (Math.random() - 0.5) * 30, y: s.y - 10, on: s.on }; }).filter((p) => p.on);
          if (add.length) setPops((a) => [...a, ...add].slice(-14));
        }
        setKills((k) => (k.length === match.kills.length && k[k.length - 1]?.id === match.kills[match.kills.length - 1]?.id ? k : match.kills.slice(-5)));
      }
      void prevBanner;
    };
    raf = requestAnimationFrame(loop);

    // limpa banners/avisos/pops com o tempo
    const gc = window.setInterval(() => {
      setBanners((b) => (b.length ? b.slice(1) : b));
    }, 2600);
    const gc2 = window.setInterval(() => { setAlerts((a) => (a.length ? a.slice(1) : a)); setPops((p) => (p.length ? p.slice(-6) : p)); }, 1800);

    return () => {
      alive = false; ended = true; cancelAnimationFrame(raf); ro.disconnect(); clearInterval(gc); clearInterval(gc2);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", tabOff);
      canvas.removeEventListener("contextmenu", noMenu); canvas.removeEventListener("mousedown", md); window.removeEventListener("mouseup", mu); window.removeEventListener("mousemove", mm);
      document.removeEventListener("pointerlockchange", plc); document.removeEventListener("visibilitychange", vis);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      for (const v of views.values()) { v.visual.dispose(); v.inst.dispose(); }
      for (const m of dummyMeshes.values()) m.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) { x.geometry.dispose(); (x.material as THREE.Material).dispose(); } });
      minions.dispose(); poeira.dispose(scene); arena.dispose(); noise.dispose(); canvas.removeEventListener("webglcontextlost", aoPerderGpu); canvas.removeEventListener("webglcontextrestored", aoVoltarGpu); bloom?.dispose(); bloom = null; renderer.dispose(); canvas.remove();
      delete (window as unknown as { __arenaGame?: unknown }).__arenaGame;
      delete (window as unknown as { __arenaNet?: unknown }).__arenaNet;
      gnet?.close(); netRef.current = null;
    };
  }, [cfg]);

  const hero = HEROES[snap?.hero ?? cfg.hero];
  return (
    <div className="ar-game" style={{ ["--cor" as string]: hero.cor }} data-paused={paused ? "1" : "0"} data-touch={touchMode ? "1" : "0"}>
      <div className="ar-stage" ref={host} />
      <div key={corte} className="ar-cut" aria-hidden="true" />
      <div className="ar-tags" ref={tags} aria-hidden="true" />
      {snap && !summary && snap.phase !== "over" && !(morte && !morte.fechada && !snap.alive) && <Minimap source={miniSrc} />}
      {snap && !summary && !snap.alive && snap.phase !== "over" && morte && !morte.fechada && !paused && <RepeticaoMorte rep={morte.rep} mapa={morte.mapa} onFechar={() => setMorte((m) => (m ? { ...m, fechada: true } : m))} />}
      {snap && !summary && <Hud snap={snap} cfg={{ ...cfg, hero: snap.hero }} kills={kills} banners={banners} alerts={alerts} pops={pops} pad={pad} binds={binds} tab={tab} />}
      <div className="ar-orbtip" ref={tipEl} hidden aria-hidden="true" />
      <span className="ar-fps" ref={fpsEl} aria-hidden="true" hidden={!showFps} />
      {netWait && <div className="ar-netwait" role="status">Conectando à partida…</div>}
      {semSinal && !summary && (
        <div className="ar-netwait ar-netlost" role="alert">
          <div><b>Sem sinal do anfitrião</b><small>Tentando reconectar. Se a internet caiu, dá para voltar ao lobby.</small><button type="button" className="ar-btn" onClick={onExit}><span>Voltar ao lobby</span></button></div>
        </div>
      )}
      {gpuPerdida && <div className="ar-netwait ar-netlost" role="alert"><div><b>O gráfico foi interrompido</b><small>Costuma acontecer ao trocar de aplicativo. Recuperando a imagem…</small></div></div>}
      {semGrafico && (
        <div className="ar-netwait" role="alert">
          <div style={{ display: "grid", gap: "0.8rem", justifyItems: "center", textAlign: "center", padding: "1rem" }}>
            <b>Este aparelho não conseguiu iniciar os gráficos 3D</b>
            <small style={{ font: "600 1rem Rajdhani, sans-serif", letterSpacing: "0.02em", textTransform: "none" }}>Atualize o navegador ou ative a aceleração por hardware nas configurações dele e tente de novo.</small>
            <button type="button" className="ar-btn" onClick={onExit}><span>Voltar ao lobby</span></button>
          </div>
        </div>
      )}
      {spec && !summary && (
        <div className="ar-spec" role="status">
          <b>{spec.modo === "livre" ? "CÂMERA LIVRE" : `ESPECTANDO: ${spec.nome}`}</b>
          <small>{spec.modo === "livre" ? "WASD + mouse · Shift acelera · C volta para os jogadores" : `A / D ou clique para trocar${spec.papel === "espectador" ? " · C câmera livre" : ""}`}</small>
        </div>
      )}
      {touchMode && snap && !summary && !spec && snap.phase !== "over" && (
        <TouchControls
          abilities={snap.abilities.map((a) => ({ ...a, nome: hero.habilidades.find((x) => x.key === a.key)?.nome ?? "" }))}
          ult={snap.ult} onPause={() => ctl.current?.pause()} hidden={paused && !ajustandoToque}
          editing={ajustandoToque} onDoneEditing={() => setAjustandoToque(false)}
        />
      )}
      {lockHint && !paused && !summary && snap?.phase !== "over" && !pad && <button type="button" className="ar-lockhint" onClick={resume}>Clique na tela para capturar o mouse</button>}
      {paused && !ajustandoToque && !summary && room && (
        <EscMenu
          cfg={cfg} room={room} heroAtual={snap?.hero ?? cfg.hero} sound={sound} sens={sens} binds={binds} onBinds={(b) => { setBinds(b); saveBindings(b); }}
          fps={showFps} onFps={setShowFps} qualidade={qualidade} onQualidade={setQualidade}
          onResume={resume} onExit={onExit}
          onMuted={(m) => { setSound((s) => ({ ...s, muted: m })); ctl.current?.setMuted(m); }}
          onVolume={(v) => { setSound((s) => ({ ...s, volume: v })); ctl.current?.setVolume(v); }}
          onSens={setSens} onAjustarToque={touchMode ? () => setAjustandoToque(true) : undefined}
        />
      )}
      {paused && !ajustandoToque && !summary && !room && (
        <PauseMenu
          cfg={cfg} sound={sound} sens={sens} binds={binds} onBinds={(b) => { setBinds(b); saveBindings(b); }}
          onResume={resume} onExit={onExit} onRematch={onRematch}
          onMuted={(m) => { setSound((s) => ({ ...s, muted: m })); ctl.current?.setMuted(m); }}
          onVolume={(v) => { setSound((s) => ({ ...s, volume: v })); ctl.current?.setVolume(v); }}
          onSens={setSens} onAjustarToque={touchMode ? () => setAjustandoToque(true) : undefined}
        />
      )}
      {summary && <SummaryView summary={summary} view={view} onView={setView} onRematch={onRematch} onExit={onExit} />}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Sfx } from "@/lib/arena/audio";
import { emptyInput, type Combatant, type Input } from "@/lib/arena/core/kit";
import { EscMenu, type SalaInfo } from "./EscMenu";
import { Eye, Users } from "lucide-react";
import type { OpcoesBase } from "./Opcoes";
import { definirOrcamento } from "@/lib/arena/vfxBudget";
import { ESCALADOR, PRESETS, bloomAtivo, criarEscalador, pixelRatioDe, type Qualidade } from "@/lib/arena/graficos";
import { qualidadeSalva } from "./Opcoes";
import { soundEngine } from "@/lib/arena/audio/SoundEngine";
import { soundsForEvent } from "@/lib/arena/audio/slots";
import { trilhaFinal } from "@/lib/arena/final";
import { crossed, loadPrefs, type AudioPrefs, type Canal } from "@/lib/arena/audio/mix";
import { createGameNet, type NetBoot } from "@/lib/arena/online/net/gameNet";
import { Match, type Orb, type OnlineSlot, type Alert, type Banner, type HudSnap, type KillEntry, type MatchConfig, type Summary } from "@/lib/arena/core/match";
import { clamp, flat, yawDir } from "@/lib/arena/core/math";
import { heroScale } from "@/lib/arena/core/world";
import type { AbilityKey, HeroId } from "@/lib/arena/core/types";
import { readPad, EMPTY_PAD, type PadState } from "@/lib/arena/gamepad";
import { touch, isTouchDevice, loadTouchPrefs, assistAim } from "@/lib/arena/touch";
import TouchControls from "./TouchControls";
import { HEROES } from "@/lib/arena/heroes";
import { clearCooldowns, VISUALS } from "@/lib/arena/kits";
import { loadRecord, nextRecord, saveRecord } from "@/lib/arena/records";
import { createTracers } from "@/lib/arena/render/tracers";
import { buildTreinoZonas } from "@/lib/arena/render/TreinoZonas";
import { Minions } from "@/lib/arena/render/Minions";
import { Poeira } from "@/lib/arena/render/Poeira";
import { vibrar, vibrador } from "@/lib/arena/vibrar";
import { convergedAim } from "@/lib/arena/core/aimRay";
import { carregarPrefs, definirPref, prefs } from "@/lib/arena/prefs";
import { manterTelaLigada } from "@/lib/arena/telaLigada";
import { buildArena, type ArenaScene } from "@/lib/arena/render/ArenaScene";
import { instantiateHero, type HeroInstance } from "@/lib/arena/render/AssetPipeline";
import { locoPose } from "@/lib/arena/render/locoPose";
import { HeroPoser, type PoseSpec } from "@/lib/arena/render/Rig";
import { LocoBrain, inputBusy } from "@/lib/arena/render/locoBrain";
import { probeBody } from "@/lib/arena/render/animProbe";
import { SelectiveBloom } from "@/lib/arena/render/SelectiveBloom";
import { MuzzleFlash } from "@/lib/arena/render/MuzzleFlash";
import { InputManager } from "@/lib/arena/InputManager";
import { HudBridge } from "@/lib/arena/HudBridge";
import { CameraController } from "@/lib/arena/render/CameraController";
import { applyRim, rimColor } from "@/lib/arena/render/rim";
import { Ambiente, SpawnPads } from "@/lib/arena/render/Ambiente";
import { GROUP } from "@/lib/arena/render/Animator";
import { applyLoco, isSpecial, newLoco, stepLoco, type LocoState, type Spec } from "@/lib/arena/render/locomotion";
import type { HeroVisual } from "@/lib/arena/render/visual";
import "./arena.css";
import { Hud, PauseMenu, SummaryView, type Pop } from "./GameUi";
import { FimMomento } from "./ui/FimMomento";
import { momentoFinal, ordemPodio, type MomentoFinal } from "@/lib/arena/final";
import { Minimap } from "./Minimap";
import { RepeticaoMorte } from "./Repeticao";
import { Gravador, type Corpo, type Golpe, type Repeticao } from "@/lib/arena/replay";
import { registrarPartida } from "@/lib/social/friends";
import { actionsFor, isHeld, loadBindings, saveBindings, type Bindings } from "@/lib/arena/core/keybinds";
import { miniData, type MiniData } from "@/lib/arena/core/minimap";
import { RodaGestos } from "./ui/RodaGestos";
import { EMOTES, emoteDe, vagaPorPonto, type Emote } from "@/lib/arena/emotes";

const ABS: AbilityKey[] = ["Q", "E", "SHIFT", "V", "R", "RMB"];

/** Abertura da partida: a câmera orbita o herói por 2,5 s e, dos 2,1 s em diante, encaixa atrás das costas. */

/** Efeitos que a simulação emite sozinhos (passivas) e não contam como o jogador agir: não interrompem o gesto. */
const PASSIVE_FX = new Set(['trailPoint', 'emote', 'orb', 'hitstop', 'death', 'boss_warn', 'boss_strike', 'boss_fury', 'predator']);
interface View { /** Gesto (dança) em curso: instante de início, vida de quando começou (levar dano cancela) e clipe. */ emote?: { since: number; hp: number; clip: string }; /** Grupo só deste herói para os efeitos dele: some junto com o corpo, e os efeitos seguem sendo atualizados mesmo escondidos (nada fica congelado no ar). */ vroot: THREE.Group; stepPh?: number; dyingT: number; brain: LocoBrain; loco: LocoState; sil?: THREE.Mesh; aura?: THREE.Group; id: string; hero: HeroId; inst: HeroInstance; poser: HeroPoser; visual: HeroVisual; tag: HTMLDivElement; hpFill: HTMLElement; fury?: THREE.MeshStandardMaterial[] }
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

/** Alvo do Treino: boneco acolchoado com alvo de tiro no peito, base e capacete na cor do papel (parado, zigue-zague, atirador). */
let _bullseye: THREE.CanvasTexture | null = null;
function bullseye() {
  if (_bullseye) return _bullseye;
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  [["#f2f2f2", 64], ["#d8362d", 52], ["#f2f2f2", 40], ["#d8362d", 28], ["#f2f2f2", 16], ["#d8362d", 7]].forEach(([col, r]) => { x.fillStyle = col as string; x.beginPath(); x.arc(64, 64, r as number, 0, Math.PI * 2); x.fill(); });
  return (_bullseye = new THREE.CanvasTexture(c));
}
function makeSentinel(color: number, h: number) {
  const g = new THREE.Group(), k = h / 1.8;
  const cloth = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3446, metalness: 0.6, roughness: 0.4 });
  const trim = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.35 });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, (y - 0.5) * h, z); m.castShadow = true; g.add(m); return m; };
  part(new THREE.CylinderGeometry(0.6 * k, 0.68 * k, 0.1 * k, 20), dark, 0, 0.03);                    // base
  part(new THREE.TorusGeometry(0.6 * k, 0.045 * k, 8, 36).rotateX(Math.PI / 2), trim, 0, 0.065);      // anel do papel
  part(new THREE.CylinderGeometry(0.07 * k, 0.07 * k, 0.5 * k, 8), dark, 0, 0.17);                    // haste
  part(new THREE.CylinderGeometry(0.36 * k, 0.3 * k, 0.74 * k, 16), cloth, 0, 0.5);                   // tronco acolchoado
  const board = new THREE.Mesh(new THREE.CircleGeometry(0.27 * k, 28), new THREE.MeshBasicMaterial({ map: bullseye(), toneMapped: false }));
  board.position.set(0, (0.53 - 0.5) * h, 0.335 * k); g.add(board);                                  // alvo no peito
  part(new THREE.SphereGeometry(0.17 * k, 12, 10), cloth, -0.42 * k, 0.7);                    // ombros
  part(new THREE.SphereGeometry(0.17 * k, 12, 10), cloth, 0.42 * k, 0.7);
  part(new THREE.CapsuleGeometry(0.09 * k, 0.26 * k, 4, 8), cloth, -0.5 * k, 0.53).rotation.z = 0.12;
  part(new THREE.CapsuleGeometry(0.09 * k, 0.26 * k, 4, 8), cloth, 0.5 * k, 0.53).rotation.z = -0.12;
  part(new THREE.SphereGeometry(0.2 * k, 16, 12), cloth, 0, 0.9);                                     // cabeça
  part(new THREE.SphereGeometry(0.215 * k, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), trim, 0, 0.915);  // capacete na cor do papel
  part(new THREE.BoxGeometry(0.26 * k, 0.05 * k, 0.1 * k), dark, 0, 0.885, 0.17 * k);                 // viseira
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
  room?: Omit<SalaInfo, "onFinalizar">;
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

export default function Game({ cfg, onExit, onRematch, net, roster, room, onRound, onBody }: Props) {
  const onRoundRef = useRef(onRound); onRoundRef.current = onRound;
  const onBodyRef = useRef(onBody); onBodyRef.current = onBody;
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const fpsEl = useRef<HTMLSpanElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const ctl = useRef<{ resume(): void; pause(): void; setAudio(p: Partial<AudioPrefs>): void; restaurarAudio(): AudioPrefs; previewAudio(c: Canal): void; setQualidade(q: Qualidade): void; aplicarGraficos(): void; finalizar(): void; emote(i: number): void; treino(a: "hero" | "ult" | "inf"): void; trocarHeroi(h: HeroId): void } | null>(null);
  const [snap, setSnap] = useState<HudSnap | null>(null);
  const [tab, setTab] = useState(false);
  /** Roda de gestos (B): null = fechada; número = vaga em destaque (-1 = nenhuma). */
  const [roda, setRoda] = useState<number | null>(null);
  const [rodaToque, setRodaToque] = useState<number | null>(null); // roda aberta por toque (botão Gestos); a de teclado usa `roda`
  const miniSrc = useRef<(() => MiniData) | null>(null);
  const [kills, setKills] = useState<KillEntry[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [momento, setMomento] = useState<MomentoFinal | null>(null); // câmera lenta + vencedor, entre o último abate e o pódio
  const [corte, setCorte] = useState(1); // sobe a cada troca de cena (entrada na partida, pódio): véu escuro que some em 450 ms
  const [view, setView] = useState<"podium" | "table">("podium");
  const [audio, setAudio] = useState<AudioPrefs>(() => loadPrefs(typeof localStorage !== "undefined" ? localStorage : null));
  const [sens, setSens] = useState(() => carregarPrefs().sensibilidade);
  const [showFps, setShowFps] = useState(() => carregarPrefs().mostrarFps);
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
  const opcoes: OpcoesBase = {
    audio,
    onAudio: (p) => { setAudio((a) => ({ ...a, ...p })); ctl.current?.setAudio(p); },
    onPreview: (c) => ctl.current?.previewAudio(c),
    onResetAudio: () => { const r = ctl.current?.restaurarAudio(); if (r) setAudio(r); },
    onGraficos: () => ctl.current?.aplicarGraficos(), onSens: setSens, onFps: setShowFps,
    onAjustarToque: touchMode ? () => setAjustandoToque(true) : undefined,
    username: room ? room.quem[room.eu ?? ""]?.username ?? null : null,
  };
  const netProp = useRef(net); netProp.current = net;
  const netRef = useRef<ReturnType<typeof createGameNet> | null>(null);
  const [netWait, setNetWait] = useState(!!net && net.role !== "host");
  // esperando o anfitrião por mais de 10 s: a tela preta ganha uma saída (antes não havia botão nenhum)
  const [netLento, setNetLento] = useState(false);
  useEffect(() => { if (!netWait) { setNetLento(false); return; } const t = window.setTimeout(() => setNetLento(true), 10000); return () => window.clearTimeout(t); }, [netWait]);
  const [semSinal, setSemSinal] = useState(false);
  // overlays com botão (sem sinal, espera longa, fim de partida): com o mouse travado na mira o clique não chega ao botão, então solta o ponteiro
  useEffect(() => { if ((semSinal || netLento || summary) && document.pointerLockElement) document.exitPointerLock(); }, [semSinal, netLento, summary]);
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
    renderer.setPixelRatio(1); // o valor de verdade vem de aplicarGraficos (preset + escala das Opções)
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // O mapa de sombra é refeito a cada N quadros (N vem do preset), não em todo quadro: cenário fixo + corpos que mexem pouco por quadro.
    renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    renderer.domElement.className = "ar-canvas"; el.appendChild(renderer.domElement);

    const urlMap = new URLSearchParams(window.location.search).get("mapa");
    // `?mapa=` só existe no desenvolvimento (auditoria de desempenho); em produção o mapa é sempre o fixo do modo
    const devMap = process.env.NODE_ENV !== "production" && ["bifrost", "heliporto", "neon", "santuario", "simulacao"].includes(urlMap ?? "") ? (urlMap as MatchConfig["map"]) : undefined;
    const match = new Match({ ...cfg, map: devMap, mapOverride: !!devMap });
    const netBoot = netProp.current;
    const world = match.world, player = match.player;
    const arena: ArenaScene = buildArena(renderer, match.map.id, match.map);
    const ambiente = new Ambiente(arena.scene, match.map.id, match.map.radius);
    const teamMode = cfg.mode === "duelo" || cfg.mode === "arena2v2" || cfg.mode === "dominacao";
    const pads = teamMode ? new SpawnPads(arena.scene, match.map.spawnsA, match.map.spawnsB, player.team === "b" ? "b" : "a") : null;
    miniSrc.current = () => miniData(match);
    // "como você morreu": grava os últimos segundos e congela quando o corpo do jogador cai
    const gravador = new Gravador();
    let estavaVivo = true, hpAntes = player.hp;
    const nomes = () => Object.fromEntries(world.combatants.map((c) => [c.id, match.nameOf(c.id)]));
    const scene = arena.scene;
    const poeira = new Poeira(scene);
    const flash = new MuzzleFlash(scene);
    const FLASH_COR: Record<string, string> = { armadura: "#9fe8ff", tecelao: "#ffffff", bastiao: "#9ec8ff", estrondo: "#ffe9a0", colosso: "#b6ff6a", optimus: "#9fe0ff" };
    const FLASH_EV = new Set(["shot", "salvo", "webshot", "boltShot", "beamStart", "meleeSwing"]);
    const _fp = new THREE.Vector3();
    const minions = new Minions(scene);
    if (cfg.mode === "horda") minions.crowd.warm();
    const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 400);
    const hud = new HudBridge({ setSnap, setBanners, setAlerts, setPops, setKills }, (x, y, z) => toScreen(x, y, z), () => sfx.banner());
    const cam = new CameraController(camera, world, prefs, match.phase === "countdown");
    const fxRoot = new THREE.Group(); scene.add(fxRoot);
    const tracers = createTracers(scene, (o) => o.team !== player.team);
    const zonas = cfg.mode === "treino" ? buildTreinoZonas(scene) : null;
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
    // sons de arquivo (Howler); o Sfx procedural fica só para o que a Fase 1 não cobre
    const snd = soundEngine(); snd.resume();
    const syncLegacy = (p: AudioPrefs) => { sfx.setVolume(p.geral * p.efeitos * 0.5); sfx.setMuted(p.mudo.geral || p.mudo.efeitos); };
    syncLegacy(snd.prefs);
    snd.playMusic(null, 1.5); // dentro da partida não há música: clareza total para efeitos e passos
    const flyers = new Set<string>();
    const trucks = new Set<string>();
    const sndFwd = new THREE.Vector3();
    const gnet = netBoot ? createGameNet(match, netBoot) : null;
    netRef.current = gnet;
    const online = !!gnet;
    (window as unknown as { __arenaNet?: unknown }).__arenaNet = gnet ? { role: gnet.role, get ping() { return gnet.pingMs; }, get route() { return gnet.route; } } : undefined;

    // ---------- entrada ----------
    const im = new InputManager(() => state.current.binds, () => paused);
    im.yaw = Math.atan2(player.pos.x, player.pos.z); // começa olhando para o centro da arena
    // espectador: quem segue, câmera livre e a lista de quem dá para seguir
    let followId: string | null = null, freeCam = false, specActive = false, specList: Combatant[] = [];
    const fc = { x: 0, y: 14, z: 22 };
    const cycleFollow = (dir: number) => {
      if (!specList.length) return;
      const i = specList.findIndex((c) => c.id === followId);
      followId = specList[(i + dir + specList.length * 2) % specList.length].id;
    };
    const input: Input = emptyInput();
    let paused = false, ended = false, summaryShown = false;
    const setPausedBoth = (p: boolean) => { paused = p; state.current.paused = p; setPaused(p); };

    const route = (code: string, d: boolean) => im.route(code, d);
    // ---- roda de gestos ----
    let rodaOn = false, rodaSel = -1, vcx = 0, vcy = 0;
    const abrirRoda = () => { rodaOn = true; rodaSel = -1; vcx = 0; vcy = 0; setRoda(-1); };
    const fecharRoda = () => { rodaOn = false; setRoda(null); };
    let emoteLocalAt = -9;
    /** Toca o gesto no corpo de quem o fez (só visual: a simulação não sabe; andar, atacar ou levar dano cancela). */
    const tocarEmote = (c: Combatant, em: Emote) => {
      const v = views.get(c.id), an = v?.inst.anim; if (!v || !an || !c.alive || !an.has(em.clip)) return;
      an.playOver(em.clip, { mask: "all", fadeIn: 0.25, fadeOut: 0.4 });
      v.emote = { since: world.time, hp: c.hp, clip: em.clip };
    };
    const usarEmote = (i: number) => {
      const em = EMOTES[i]; if (!em || ended || paused || !player.alive) return;
      im.emote = i + 1; im.emoteN++; emoteLocalAt = performance.now(); // vai na entrada: o anfitrião devolve o evento para todos
      tocarEmote(player, em);
    };
    const onKey = (e: KeyboardEvent, d: boolean) => {
      if (e.repeat) { if (actionsFor(state.current.binds, e.code).length && !paused) e.preventDefault(); return; }
      // roda de gestos: B segurado abre, soltar usa a vaga em destaque; 1-8 é uso rápido; Esc fecha sem usar
      if (e.code === "KeyB" && !specActive && !ended && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        if (d && !paused && !rodaOn) abrirRoda(); else if (!d && rodaOn) { const i = rodaSel; fecharRoda(); if (i >= 0) usarEmote(i); }
        e.preventDefault(); return;
      }
      if (rodaOn && d) {
        if (e.code === "Escape") { fecharRoda(); e.preventDefault(); return; }
        const m = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
        if (m) { fecharRoda(); usarEmote(Number(m[1]) - 1); e.preventDefault(); return; }
      }
      if (d) im.down.add(e.code); else im.down.delete(e.code);
      if (route(e.code, d) && !paused) e.preventDefault();
      // C segurado = espiar pelo outro ombro; ao soltar (ou sair da janela) a câmera volta ao ombro escolhido nas Opções
      if (e.code === "KeyC") cam.peek = d && !paused && !e.repeat ? true : d ? cam.peek : false;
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
    const tabOff = () => { setTab(false); cam.peek = false; if (rodaOn) fecharRoda(); };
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
      im.down.add(code); if (route(code, true) && e.button > 2) e.preventDefault();
    };
    const mu = (e: MouseEvent) => { const code = `Mouse${e.button}`; im.down.delete(code); route(code, false); };
    const noMenu = (e: Event) => e.preventDefault();
    let ignoreMouseUntil = 0;
    // Chrome às vezes entrega um movementX gigante (ao travar o mouse ou num quadro lento): vira giro de câmera sem ninguém mexer.
    const mm = (e: MouseEvent) => { if (document.pointerLockElement === canvas && !paused) {
      if (rodaOn) { // mira parada: o mouse move um cursor virtual sobre a roda
        if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
        vcx += e.movementX; vcy += e.movementY; const r = Math.hypot(vcx, vcy); if (r > 140) { vcx *= 140 / r; vcy *= 140 / r; }
        const ns = vagaPorPonto(vcx, vcy, 38); if (ns !== rodaSel) { rodaSel = ns; setRoda(ns); }
        return;
      }
      if (performance.now() < ignoreMouseUntil || Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return; const s = 0.0025 * state.current.sens; im.yaw -= e.movementX * s; im.pitch = clamp(im.pitch - e.movementY * s * (prefs.invertirY ? -1 : 1), -1.1, 1.1); } };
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
        const vroot = new THREE.Group(); vroot.name = `fx-${c.id}`; fxRoot.add(vroot);
        const visual = VISUALS[c.hero as HeroId]({ inst, fxRoot: vroot, camera, world, noise });
        if (c.hero === "tecelao" && !c.boss) liftDark(inst);
        applyRim(inst.model, rimColor(c.team, player.team, c === player), c === player ? 0.5 : 0.6);
        let aura: THREE.Group | undefined;
        const extra = (c.scale ?? 1) / heroScale(c.hero); // o modelo do Hulk e do Optimus já nasce maior
        if (extra !== 1) inst.pivot.scale.setScalar(extra);
        if (c.boss || c.elite) aura = corruptBoss(inst, extra);
        const { tag, fill } = makeTag(c);
        // contorno de aliado atrás de paredes: cápsula azul leve, só aparece quando a linha de visão está bloqueada
        const sil = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, Math.max(0.2, c.height - 0.8), 4, 12), new THREE.MeshBasicMaterial({ color: "#2fc4ff", transparent: true, opacity: 0.34, depthTest: false, depthWrite: false }));
        sil.position.y = c.height / 2; sil.renderOrder = 998; sil.visible = false; inst.pivot.add(sil);
        views.set(c.id, { vroot, dyingT: -1, brain: new LocoBrain(), loco: newLoco(), id: c.id, hero: c.hero as HeroId, inst, poser, visual, tag, hpFill: fill, sil, aura });
      }).catch(() => loading.delete(c.id));
    };

    // ---------- tela ----------
    let bloom: SelectiveBloom | null = null; // brilho seletivo: só no preset Alto (ou quando o jogador liga nas Opções)
    let gfx = PRESETS.medio, shadowTick = 0;
    // resolução dinâmica: sob 55 FPS a escala interna cai (até 0,75x) e volta quando o aparelho aguenta de novo
    const escalador = criarEscalador(); let baseRatio = 1;
    // Personagens animados dos inimigos: ficam só em Médio e Alto; se mesmo na resolução mínima o aparelho não segura, voltam os robôs (até recarregar).
    let multidaoSemFolego = false;
    // Escada de cortes quando a resolução já está no piso e o FPS segue abaixo de 57 (cada passo a cada 2 s): brilho, sombra mais leve e por fim a multidão de personagens com pele.
    let cortes = 0;
    const cortarMais = () => {
      cortes++; api.perf.cortes = cortes;
      if (cortes === 1 && bloom) { bloom.dispose(); bloom = null; return; }
      if (cortes <= 2) { gfx = { ...gfx, sombra: Math.min(gfx.sombra, 512), sombraACada: Math.max(gfx.sombraACada, 4) }; scene.traverse((o) => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight && l.castShadow && l.shadow.mapSize.x !== gfx.sombra) { l.shadow.mapSize.set(gfx.sombra, gfx.sombra); l.shadow.map?.dispose(); l.shadow.map = null; } }); return; }
      if (minions.crowd.enabled) { multidaoSemFolego = true; minions.crowd.enabled = false; }
    };
    // Culling de animação: fora da tela o esqueleto anima a 10 Hz; no campo de visão e longe (> 20 m), a 30 Hz. Perto e visível: todo quadro.
    const frustum = new THREE.Frustum(), projView = new THREE.Matrix4(), cullSph = new THREE.Sphere(), poseAcc = new Map<string, number>();
    const fit = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); bloom?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    // marcadores do objetivo da Horda: anel no chão, preenchimento pelo progresso e uma coluna de luz
    const objMarks = [0, 1, 2].map(() => {
      const g = new THREE.Group(); g.visible = false;
      const mk = (geo: THREE.BufferGeometry, color: number, op: number, add = true) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }));
      const ring = mk(new THREE.RingGeometry(0.94, 1, 48), 0xffffff, 0.9); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
      const fill = mk(new THREE.CircleGeometry(1, 40), 0xffffff, 0.35); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.05;
      const pillar = mk(new THREE.CylinderGeometry(1, 1, 36, 20, 1, true), 0xffffff, 0.16); pillar.position.y = 18;
      g.add(ring, fill, pillar); scene.add(g);
      return { g, ring, fill, pillar };
    });
    const objColor = { fountain: 0x2fc4ff, generators: 0xffc21a, tower: 0xff4057, purge: 0xff7a1a } as const;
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
    /** Só para teste/depuração: força o eixo de movimento (frente, direita) em vez das teclas, para andar em qualquer ângulo. */
    let axisOv: { f: number; r: number } | null = null;
    /** Distância (m) suavizada do raio central da câmera, para a convergência da mira não pular. */
    let aimT = 60;
    /** Só depuração: desliga a convergência para comparar com o tiro paralelo da câmera. */
    let convergir = true;
    const api = {
      match, world, player,
      emote: (i: number) => usarEmote(i),
      trocarHeroi: (h: HeroId) => { if (cfg.mode === "treino") match.swapHero(h); },
      treino: (a: "hero" | "ult" | "inf") => { if (cfg.mode !== "treino") return; if (a === "hero") match.cycleHero(); else if (a === "ult") match.fillUlt(); else match.toggleInfinito(); },
      resume: () => { if (ended) return; setPausedBoth(false); lock(); },
      // líder: termina agora, valendo o placar de agora (a tela final sobe para todos pelo estado da partida)
      finalizar: () => { match.finishNow(); if (!ended) { setPausedBoth(false); lock(); } },
      pause: () => { if (ended) return; setPausedBoth(true); if (document.pointerLockElement === canvas) document.exitPointerLock?.(); for (const k of im.down) im.down.delete(k); im.lmbDown = false; },
      // Qualidade de desempenho: resolução menor e sem sombra projetada (a passada de sombra é o que mais pesa no celular).
      // Relê o preset salvo e as Opções: escala de resolução, tamanho e ritmo da sombra, e o brilho (bloom).
      aplicarGraficos: () => {
        const q: Qualidade = qualidadeSalva();
        gfx = PRESETS[q]; definirOrcamento(q);
        minions.crowd.enabled = q !== "performance" && !multidaoSemFolego;
        baseRatio = pixelRatioDe(window.devicePixelRatio, q, prefs.escalaRes); escalador.reset();
        renderer.setPixelRatio(baseRatio); fit();
        scene.traverse((o) => {
          const l = o as THREE.DirectionalLight;
          // só o sol projeta sombra (a luz de contorno e a de preenchimento não: cada uma seria mais uma passada de sombra)
          if (!l.isDirectionalLight || !l.castShadow) return;
          if (l.shadow.mapSize.x !== gfx.sombra) { l.shadow.mapSize.set(gfx.sombra, gfx.sombra); l.shadow.map?.dispose(); l.shadow.map = null; }
        });
        shadowTick = 0; cortes = 0; multidaoSemFolego = false;
        if (!bloomAtivo(q, prefs.bloom)) { bloom?.dispose(); bloom = null; }
        else if (!bloom) { try { bloom = new SelectiveBloom(renderer, scene, camera, el.clientWidth || 1, el.clientHeight || 1); } catch { bloom = null; } }
        fit();
      },
      setQualidade: (q: Qualidade) => { try { localStorage.setItem("cronoverso:arena:qualidade", q); } catch { /* sem armazenamento */ } definirPref("bloom", null); definirPref("escalaRes", null); api.aplicarGraficos(); },
      setAudio: (p: Partial<AudioPrefs>) => { snd.setPrefs(p); syncLegacy(snd.prefs); },
      restaurarAudio: () => { snd.restaurarPadrao(); syncLegacy(snd.prefs); return snd.prefs; },
      previewAudio: (c: Canal) => snd.preview(c),
      press: (k: AbilityKey) => { im.pressedQ[k] = true; },
      /** Depuração: toca um clipe de corpo inteiro no herói do jogador (capturas de tela). */
      debugHas: (n: string) => views.get(player.id)?.inst.anim?.has(n),
      debugPlay: (n: string, from?: number, speed?: number) => { views.get(player.id)?.inst.anim?.playOver(n, { mask: "all", fadeIn: from === undefined ? 0.6 : 0.01, fadeOut: 0.6, from, speed }); },
      boneNames: () => { const v = views.get(player.id); return v ? [...v.inst.bones.keys()].filter((n) => /hand|index|pinky/i.test(n)) : []; },
      orbit: (ang: number | null, dist = 3.2, dy = 0) => { cam.debugOrbit = ang === null ? null : { ang, dist, dy }; },
      moveAxis: (f: number | null, r = 0) => { axisOv = f === null ? null : { f, r }; },
      /** Medidas do escudo e do martelo contra a mão e o antebraço do herói que o jogador controla (varredura de locomoção). */
      probe: () => {
        const v = views.get(player.id); if (!v) return null;
        const inst = v.inst, an = inst.anim;
        const q = new THREE.Quaternion(), qi = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
        const loc = (prop: THREE.Object3D | undefined, bone: THREE.Object3D | undefined) => {
          if (!prop || !bone || !prop.visible) return null;
          inst.pivot.updateMatrixWorld(true);
          bone.getWorldPosition(a); bone.getWorldQuaternion(qi).invert();
          prop.getWorldPosition(b); b.sub(a).applyQuaternion(qi);
          prop.getWorldQuaternion(q); q.premultiply(qi);
          return { p: [b.x, b.y, b.z], q: [q.x, q.y, q.z, q.w] };
        };
        return { base: an?.base ?? null, speed: Math.hypot(player.vel.x, player.vel.z), grounded: player.grounded, shield: loc(inst.shield, inst.rig.foreArmL), hammer: loc(inst.hammer, inst.rig.handR) };
      },
      hold: (k: string, on: boolean) => { if (on) im.down.add(k); else im.down.delete(k); },
      lmb: (on: boolean) => { if (on && !im.lmbDown) im.lmbPressed = true; im.lmbDown = on; },
      jump: (dbl = false) => { im.jumpPressed = true; if (dbl) im.doubleJump = true; },
      look: (y: number, p: number) => { im.yaw = y; im.pitch = p; },
      fillUlt: () => { player.ult = 100; },
      toggleInfinito: () => match.toggleInfinito(),
      foes: () => world.combatants.filter((c) => c.team !== player.team && c.alive).map((c) => ({ id: c.id, x: c.pos.x, y: c.pos.y, z: c.pos.z, hp: c.hp, max: c.maxHp })),
      crowdOn: (on: boolean) => { minions.crowd.enabled = on; },
      crowdStats: () => ({ n: minions.crowd.count(), ms: minions.crowd.lastMs, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
      cityProbe: () => { // quantos blocos da cidade a câmera enxerga e o tamanho das esferas de corte (depuração)
        const f = new THREE.Frustum(), pm = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); f.setFromProjectionMatrix(pm);
        let total = 0, vis = 0, rMin = Infinity, rMax = 0; const sp = new THREE.Sphere();
        scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !/^fruzer_/.test(m.name)) return; total++; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); sp.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld); rMin = Math.min(rMin, sp.radius); rMax = Math.max(rMax, sp.radius); if (f.intersectsSphere(sp)) vis++; });
        return { total, vis, rMin: +rMin.toFixed(2), rMax: +rMax.toFixed(2) };
      },
      camPos: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }),
      convergir: (on: boolean) => { convergir = on; },
      bonus: (n: number) => { world.giveBonus(player, n, { seconds: 60, cap: 300 }); },
      resetCd: () => clearCooldowns(player, ABS),
      finish: (r: "win" | "lose") => match.finish(r),
      kill: () => { world.damage(player, 1e9, player, { pierce: true, tag: "dbg" }); },
      skip: () => { if (match.phase === "countdown") match.phaseT = 0.02; },
      teleport: (x: number, z: number) => { player.pos.x = x; player.pos.z = z; },
      orbs: () => match.orbs.map((o) => ({ kind: o.kind, active: o.active, x: o.pos.x, y: o.pos.y, z: o.pos.z, amount: o.amount })),
      objMarks: () => objMarks.map((m) => [m.g.visible, m.g.position.x, m.g.position.z, m.fill.scale.x]),
      openOrbs: () => { for (const o of match.orbs) { o.active = true; o.readyAt = 0; } },
      wave: (n: number) => { match.wave = n - 1; match.hs.phase = "break"; match.hs.timer = 0.05; },
      /** Dano de teste no jogador, vindo do primeiro inimigo (capturas da Muralha do Capitão). */
      dmg: (n: number) => { const f = world.combatants.find((c) => c.team !== player.team && c.alive); if (f) world.damage(player, n, f, { tag: "dbg" }); },
      obs: () => world.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r, h: o.h ?? 4.4 })),
      pos: () => ({ x: player.pos.x, y: player.pos.y, z: player.pos.z }),
      /** Sonda de animação do jogador (diagnóstico): clipe-base, sobreposição, altura do pivô e do quadril. */
      loco: () => { const v = views.get(player.id); const an = v?.inst.anim; return { base: an?.base ?? null, over: an?.overName ?? null, grounded: player.grounded, vy: player.vel.y, pivotY: v?.inst.pivot.position.y ?? null, special: isSpecial(player), moveLock: player.moveLock, gs: player.gravityScale, cling: (player.kit as { cling?: boolean }).cling ?? null, armsBlend: an?.armsBlend ?? null, dbg: an?.debug(), rot: v ? [v.inst.pivot.rotation.x, v.inst.pivot.rotation.y, v.inst.pivot.rotation.z].map((n) => +n.toFixed(2)) : null, modelY: v?.inst.model.position.y ?? null }; },
      hurtBoss: (pct: number) => { for (const c of world.combatants) if (c.boss && c.alive) c.hp = c.maxHp * pct; },
      state: () => ({ phase: match.phase, t: world.time, hp: player.hp, ult: player.ult, pos: { ...player.pos }, scores: { ...match.scores }, wave: match.wave, enemies: world.combatants.filter((c) => c.team !== player.team && c.alive).length }),
      /** Medição da animação do jogador (corpo, tronco e pés em relação à mira): usada pelos scripts de verificação. */
      animProbe: () => { const v = views.get(player.id); return v ? probeBody(v.inst, player, v.brain) : null; },
      clipHeadings: () => (views.get(player.id)?.inst.anim as unknown as { headings?: () => unknown } | undefined)?.headings?.() ?? null,
      perf: { fps: 0, min: 999, samples: [] as number[], escala: 1, cortes: 0, /** ms médios por quadro em cada trecho do laço (depuração): sim+entrada, corpos, multidão, resto, desenho */ ms: { sim: 0, corpos: 0, multidao: 0, resto: 0, desenho: 0 } },
      /** Auditoria de draw calls: malhas visíveis do cenário agrupadas por tipo de geometria e material (ignora personagens e efeitos). */
      /** Heróis com visual na cena e quantos corpos com esqueleto existem de fato (se for maior que os heróis, há clone). */
      viewsInfo: () => { let skinned = 0; scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned++; }); return { views: [...views.values()].map((x) => x.hero), loading: [...loading], skinned, elapsed: match.snapshot().elapsed, phase: match.snapshot().phase, guard: !!(player.kit as { guard?: boolean } | undefined)?.guard }; },
      meshReport: () => {
        const g = new Map<string, number>(); let inst = 0, total = 0;
        scene.traverse((o) => {
          const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return;
          let p: THREE.Object3D | null = o, vis = true; while (p) { if (!p.visible) { vis = false; break; } p = p.parent; } if (!vis) return;
          total++; if ((m as THREE.InstancedMesh).isInstancedMesh) inst++;
          const mat = Array.isArray(m.material) ? m.material[0] : m.material;
          const k = `${m.geometry.type}|${mat.type}|${mat.name || mat.uuid.slice(0, 6)}|${(m as THREE.InstancedMesh).isInstancedMesh ? "inst" : "mesh"}|${m.castShadow ? "S" : "-"}`;
          g.set(k, (g.get(k) ?? 0) + 1);
        });
        return { total, instanced: inst, grupos: [...g.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25) };
      },
      /** Contadores do renderer para a auditoria de desempenho (draw calls, geometrias, texturas). */
      stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, pixelRatio: renderer.getPixelRatio(), lights: (() => { let n = 0; scene.traverse((o) => { if ((o as THREE.Light).isLight) n++; }); return n; })(), pointLights: (() => { let n = 0; scene.traverse((o) => { if ((o as THREE.PointLight).isPointLight) n++; }); return n; })() }),
    };
    ctl.current = api as unknown as typeof ctl.current;
    api.aplicarGraficos(); // a escolha (ou o padrão do aparelho) vale já na primeira imagem
    (window as unknown as { __arenaGame: typeof api }).__arenaGame = api;

    // ---------- laço ----------
    let lastSpecKey = "";
    let netWaitOn = !!netBoot && netBoot.role !== "host";
    let semSinalOn = false;
    let fimSlow = 1; // 1 = tempo normal; cai para ~0,18 quando a partida acaba (câmera lenta)
    let idleIn: Input | null = null;
    let raf = 0, last = performance.now(), acc = 0, t = 0, frames = 0, fpsT = 0, stepD = 0, wasGround = true, fallV = 0, podiumT = 0, overT = 0;
    let wasCd: Record<string, number> = {}, prevPhase = match.phase, prevCount = 99, prevHp = player.hp, prevAlive = true;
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
    let podiumCrown: THREE.Group | null = null;
    const podiumCards = new Map<string, HTMLElement>(), podiumTags = new Map<string, HTMLElement>(), _pv = new THREE.Vector3();
    const podiumSlots: { id: string; x: number; z: number; lx: number; rows: Summary["rows"][number]; won: boolean; nextAt: number; ci: number }[] = [];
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
      const rows = ordemPodio(s.rows); // MVP no centro do pódio (a mesma ordem dos cartões da tela final)
      const myTeam = s.rows.find((r) => r.you)?.team;
      const spot = findPodiumSpot(rows.length); Object.assign(podiumSpot, { x: spot.x, z: spot.z, yaw: spot.yaw });
      const sn = Math.sin(spot.yaw), cs = Math.cos(spot.yaw);
      const plat = new THREE.Mesh(new THREE.BoxGeometry(rows.length * 2.2 + 1, 0.4, 3.6), new THREE.MeshStandardMaterial({ color: "#10131c", metalness: 0.6, roughness: 0.4 }));
      plat.position.set(spot.x, 0.2, spot.z); plat.rotation.y = spot.yaw; plat.receiveShadow = true; podiumGroup.add(plat);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(rows.length * 2.2 + 1, 0.06, 0.1), new THREE.MeshBasicMaterial({ color: "#ffc21a" })); edge.position.set(spot.x + 1.8 * sn, 0.43, spot.z + 1.8 * cs); edge.rotation.y = spot.yaw; podiumGroup.add(edge);
      // x, z de cada lugar já em coordenadas do mundo (giradas pelo ângulo do pódio)
      rows.forEach((r, i) => { const lx = (i - (rows.length - 1) / 2) * 2.2, lz = r.mvp ? 0.5 : 0; podiumSlots.push({ id: r.id, x: spot.x + lx * cs + lz * sn, z: spot.z - lx * sn + lz * cs, lx, rows: r, won: r.mvp || s.mode === "horda" || (s.result === "win" ? r.team === myTeam : s.result === "lose" ? r.team !== myTeam : false), nextAt: 0, ci: 0 }); });
      // as poses do pódio se repartem entre todos: 2 de vitória e 3 de derrota, em rodízio (ninguém ao lado repete a mesma)
      { let w = 0, l = 0; for (const sl of podiumSlots) sl.ci = sl.won ? w++ % 2 : l++ % 3; }
      for (const c of world.combatants) { const v = views.get(c.id); if (v && !podiumSlots.some((p) => p.id === c.id)) v.inst.pivot.visible = false; }
      for (const m of dummyMeshes.values()) m.visible = false;
      tags.current?.replaceChildren();
      arena.setPedestalsVisible(false);
      // luz dramática: refletor quente de cima e contraluz azul atrás do pódio (a luz do dia deixava a foto final chata)
      const foco = new THREE.SpotLight(0xffe2a8, 320, 40, 0.62, 0.55, 1.2); foco.position.set(spot.x + sn * 2.5, 9, spot.z + cs * 2.5); foco.target.position.set(spot.x, 1, spot.z);
      const contra = new THREE.SpotLight(0x2f7bff, 200, 40, 0.7, 0.6, 1.2); contra.position.set(spot.x - sn * 6, 5, spot.z - cs * 6); contra.target.position.set(spot.x, 1.2, spot.z);
      podiumGroup.add(foco, foco.target, contra, contra.target);
      // MVP: coroa dourada flutuando sobre a cabeça, com brilho
      const mv = podiumSlots.find((p) => p.rows.mvp);
      if (mv) {
        const mat = new THREE.MeshStandardMaterial({ color: "#ffc21a", emissive: "#ff9d00", emissiveIntensity: 1.1, metalness: 0.8, roughness: 0.25 });
        const crown = new THREE.Group();
        crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.14, 24, 1, true), mat));
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), mat); sp.position.set(Math.cos(a) * 0.28, 0.17, Math.sin(a) * 0.28); crown.add(sp); }
        crown.scale.setScalar(0.75); crown.position.set(mv.x, 2.2, mv.z); podiumGroup.add(crown); podiumCrown = crown;
      }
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

    let touchMeleePrev = false;
    const tm = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, n: 0 };
    // `bg`: quadro movido pelo relógio do Worker com a aba escondida (o navegador não chama requestAnimationFrame lá): só simula e fala com a rede, sem desenhar
    const loop = (now: number, bg = false) => {
      if (!bg) raf = requestAnimationFrame(loop);
      const tA = performance.now();
      const raw = (now - last) / 1000;
      const dt = (window as unknown as { __arenaFixedDt?: number }).__arenaFixedDt ?? Math.min(0.05, raw) * ((window as unknown as { __arenaSlow?: number }).__arenaSlow ?? 1) * fimSlow; last = now; // __arenaSlow: câmera lenta só para capturas
      if (!paused && !ended) { const ne = escalador.quadro(raw); if (ne !== null) { renderer.setPixelRatio(Math.max(0.5, baseRatio * ne)); fit(); api.perf.escala = ne; } if (escalador.cortar()) cortarMais(); }
      if (!paused) t += dt;
      const real = readPad();
      setPad((p) => (p === real.connected ? p : real.connected));
      // toque: mira assistida e tiro automático puxam a mira para o inimigo mais próximo do centro
      let autoFire = false;
      if (touch.active && !paused && !ended && player.alive) {
        const s = 0.0034 * state.current.sens;
        im.yaw -= touch.lookDX * s; im.pitch = clamp(im.pitch - touch.lookDY * s * (prefs.invertirY ? -1 : 1), -1.1, 1.1); touch.lookDX = touch.lookDY = 0;
        const eye = { x: player.pos.x, y: player.pos.y + 1.55, z: player.pos.z };
        const pts: { x: number; y: number; z: number }[] = [];
        for (const c of world.combatants) if (c.alive && c.team !== player.team) pts.push({ x: c.pos.x, y: c.pos.y + c.height * 0.62, z: c.pos.z });
        // herói só de corpo a corpo (Hulk, Capitão): a mira só puxa para quem está perto e o golpe automático só sai ao alcance do ataque
        const reach = HEROES[player.hero as HeroId]?.alcanceCorpo;
        const rate = touch.fire ? 9 : 1.6, a = assistAim(im.yaw, im.pitch, eye, pts, touch.assist ? 1 - Math.exp(-dt * rate) : 0, touch.fire ? 0.24 : 0.16, reach ? reach + 2.5 : 34);
        im.yaw = a.yaw; im.pitch = clamp(a.pitch, -1.1, 1.1);
        autoFire = touch.autoFire && (reach ? assistAim(im.yaw, im.pitch, eye, pts, 0, 0.6, reach + 0.3, 0.6).onTarget : a.onTarget);
      }
      const pd: PadState = touch.active
        ? { ...EMPTY_PAD, connected: true, moveX: touch.moveX, moveY: touch.moveY, fire: touch.fire || autoFire, jump: touch.jump, Q: touch.Q, E: touch.E, SHIFT: touch.SHIFT, V: touch.V, R: touch.R, RMB: touch.RMB }
        : real;
      // golpe rápido no toque: um toque = um golpe (borda de subida)
      if (touch.active && touch.melee && !touchMeleePrev && !paused && !ended) im.meleePressed = true;
      touchMeleePrev = touch.active && touch.melee;

      // pausa pelo controle
      if (pd.pause && !im.padPrev.pause && !ended) { if (paused) api.resume(); else api.pause(); }
      for (const c of world.combatants) if (!views.has(c.id) && !loading.has(c.id) && (!ended || podiumBuilt === false)) ensureView(c);

      if ((!paused || online) && !ended) {
        if (pd.connected) {
          const s = 2.6 * state.current.sens * dt;
          im.yaw -= pd.lookX * s; im.pitch = clamp(im.pitch - pd.lookY * s * 0.8, -1.1, 1.1);
          if (pd.jump && !im.padPrev.jump) { im.jumpPressed = true; const n = performance.now(); if (n - im.lastJump < 280) im.doubleJump = true; im.lastJump = n; }
          for (const k of ["Q", "E", "SHIFT", "V", "R", "RMB"] as const) if (pd[k] && !im.padPrev[k]) im.pressedQ[k] = true;
          if (pd.fire && !im.padPrev.fire) im.lmbPressed = true;
        }
        im.padPrev = { jump: pd.jump, fire: pd.fire, pause: pd.pause, Q: pd.Q, E: pd.E, SHIFT: pd.SHIFT, V: pd.V, R: pd.R, RMB: pd.RMB };
        acc += dt;
        while (acc >= world.dt) {
          acc -= world.dt;
          if (performance.now() < freezeUntil) continue; // hitstop global: congela a simulação por alguns milissegundos
          if (!online || gnet!.role === "host") for (const c of world.combatants) { let q = prevPos.get(c.id); if (!q) { q = { x: 0, y: 0, z: 0 }; prevPos.set(c.id, q); } q.x = c.pos.x; q.y = c.pos.y; q.z = c.pos.z; }
          const fwd = flat(yawDir(im.yaw)); const right = { x: -fwd.z, y: 0, z: fwd.x };
          const B = state.current.binds;
          let f = (isHeld(B, "forward", im.down) ? 1 : 0) - (isHeld(B, "back", im.down) ? 1 : 0) - (pd.connected ? pd.moveY : 0);
          let r = (isHeld(B, "right", im.down) ? 1 : 0) - (isHeld(B, "left", im.down) ? 1 : 0) + (pd.connected ? pd.moveX : 0);
          if (axisOv) { f = axisOv.f; r = axisOv.r; }
          const m = Math.max(1, Math.hypot(f, r));
          input.move.x = (fwd.x * f + right.x * r) / m; input.move.z = (fwd.z * f + right.z * r) / m;
          const cp = Math.cos(im.pitch);
          input.aim = { x: -Math.sin(im.yaw) * cp, y: Math.sin(im.pitch), z: -Math.cos(im.yaw) * cp };
          // câmera sobre o ombro: o tiro sai da cabeça rumo ao que a mira cobre (cenário ou corpo), não paralelo à câmera
          if (convergir && !specActive && player.alive && cam.introB < 0.003 && !cam.debugOrbit) {
            const cr = convergedAim(world, camera.position, input.aim, { x: player.pos.x, y: player.pos.y + 1.5, z: player.pos.z }, player.id, aimT);
            aimT += (cr.t - aimT) * (1 - Math.exp(-world.dt * 16));
            input.aim = cr.dir;
          }
          input.jump = isHeld(B, "jump", im.down) || pd.jump; input.jumpPressed = im.jumpPressed; input.doubleJump = im.doubleJump;
          input.lmb = im.lmbDown || pd.fire; input.lmbPressed = im.lmbPressed; input.melee = im.meleePressed;
          input.pressed = { ...im.pressedQ };
          input.emote = im.emote; input.emoteN = im.emoteN;
          input.held = { Q: isHeld(B, "Q", im.down) || pd.Q, E: isHeld(B, "E", im.down) || pd.E, SHIFT: isHeld(B, "SHIFT", im.down) || pd.SHIFT, V: isHeld(B, "V", im.down) || pd.V, R: isHeld(B, "R", im.down) || pd.R, RMB: im.rmbDown || pd.RMB };
          im.jumpPressed = false; im.doubleJump = false; im.lmbPressed = false; im.meleePressed = false; for (const k of Object.keys(im.pressedQ)) delete im.pressedQ[k as AbilityKey];
          const frameInput: Input = { ...input, move: { ...input.move }, aim: { ...input.aim }, pressed: { ...input.pressed }, held: { ...input.held } };
          // menu Esc aberto: online a partida não para; o corpo só fica parado
          if (paused) { frameInput.move = { x: 0, z: 0 }; frameInput.jump = frameInput.jumpPressed = frameInput.doubleJump = frameInput.lmb = frameInput.lmbPressed = frameInput.melee = false; frameInput.pressed = {}; frameInput.held = {}; }
          idleIn = { ...frameInput, move: { x: 0, z: 0 }, jump: false, jumpPressed: false, doubleJump: false, lmb: false, lmbPressed: false, melee: false, pressed: {}, held: {} };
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
          if (r) { let mapa: Pick<MiniData, "radius" | "terrain" | "point"> | null = null; try { const d = miniData(match); mapa = { radius: d.radius, terrain: d.terrain, point: d.point }; } catch { mapa = null; } setMorte({ rep: r, mapa, fechada: true }); }
        } else if (!estavaVivo && player.alive) setMorte(null);
        estavaVivo = player.alive;
      } else if (gnet && gnet.role === "host" && ended && idleIn) {
        // fim de partida: o anfitrião vai ao pódio, mas continua servindo a rede (parado). Antes a simulação parava na hora e o último snapshot, que trazia
        // a morte e o fim, podia nunca chegar: o convidado seguia "vivo" e depois via "sem sinal do anfitrião".
        acc += Math.min(0.05, raw); // relógio real: a câmera lenta do fim não pode atrasar os snapshots
        while (acc >= world.dt) { acc -= world.dt; gnet.tick(idleIn); }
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
        const abFired: string[] = [];
        for (const k of ABS) { const was = wasCd[k] ?? 0; if (was <= 0 && player.cd[k] > 0 && k !== "R") abFired.push(k); }
        if (player.ult < wasCd.ult && wasCd.ult >= 100) { abFired.push("R"); cam.shake = Math.max(cam.shake, 0.5); }
        wasCd = { ...player.cd, ult: player.ult };
        if (player.hp < prevHp - 0.5) { sfx.hurt(); vibrar("dano"); cam.shake = Math.max(cam.shake, Math.min(0.5, (prevHp - player.hp) / 80)); }
        prevHp = player.hp;
        // quem (re)nasce volta a olhar para o centro: a simulação já vira o corpo, mas o ângulo da câmera é local e ficaria apontando para a parede
        if (player.alive !== prevAlive) { if (!player.alive) sfx.death(); else if (!specActive) { im.yaw = player.yaw; im.pitch = -0.12; } prevAlive = player.alive; }
        const snapPhase = match.phase;
        if (snapPhase === "countdown") { const c = Math.ceil(match.phaseT); if (c !== prevCount) { prevCount = c; if (c > 0) snd.play("ui/countdown"); } }
        if (prevPhase === "countdown" && snapPhase === "live") snd.play("ui/countdown");
        if (netBoot?.role === "host" && (snapPhase === "live" || snapPhase === "suddenDeath") !== (prevPhase === "live" || prevPhase === "suddenDeath")) onRoundRef.current?.(snapPhase === "live" || snapPhase === "suddenDeath");
        if (snapPhase === "countdown" && prevPhase !== "countdown") { im.yaw = player.yaw; im.pitch = -0.12; cam.restartIntro(); }
        prevPhase = snapPhase;
        // passos por piso e pouso (só o jogador local): a cada ~2 m andados; mais curto correndo
        if (player.alive && !paused) {
          const sp = Math.hypot(player.vel.x, player.vel.z);
          const pv = views.get(player.id), clipN = pv?.inst.anim?.active ? pv.inst.anim.clipName : null;
          const hasContacts = !!pv && pv.inst.anim!.contactsOf(clipN).length > 0;
          if (player.grounded && sp > 2.5 && !hasContacts) {
            // sem animador de ciclo (voo, investida): cai no passo por distância
            stepD += sp * dt;
            if (stepD >= (sp > 9 ? 2.6 : 1.9)) { stepD = 0; snd.footstep({ own: true }); }
          } else if (!player.grounded) { fallV = Math.max(fallV, -player.vel.y); }
          if (player.grounded && !wasGround && fallV > 5) { snd.play("shared/land", { own: true, vol: Math.min(1, fallV / 18) }); cam.shake = Math.max(cam.shake, Math.min(0.3, fallV / 40)); cam.fovKick = Math.max(cam.fovKick, -2); if (prefs.efeitosCamera) poeira.spawn(player.pos.x, player.pos.y, player.pos.z, Math.min(1, fallV / 22)); }
          if (!player.grounded && wasGround && player.vel.y > 3) snd.play("shared/jump", { own: true });
          if (prefs.efeitosCamera && !player.grounded && wasGround && player.vel.y > 3) poeira.spawn(player.pos.x, player.pos.y, player.pos.z, 0.15);
          if (player.grounded) fallV = 0;
          wasGround = player.grounded;
        }
        // gesto em curso: andar, pular, cair, levar dano, morrer ou acabar o clipe encerra
        for (const [id, v] of views) {
          const em = v.emote; if (!em) continue;
          const c = world.combatants.find((x) => x.id === id), an = v.inst.anim;
          if (!c || !an || an.overName !== em.clip) { v.emote = undefined; continue; }
          if (!c.alive || c.hp < em.hp - 0.01 || (world.time - em.since > 0.3 && (Math.hypot(c.vel.x, c.vel.z) > 0.8 || !c.grounded))) { an.cancelOver(0.15); v.emote = undefined; }
        }
        // passos de todos, no instante em que o pé toca o chão no clipe de ciclo do Animator
        for (const c of world.combatants) {
          const v = views.get(c.id), an = v?.inst.anim;
          if (!v || !an?.active || !c.alive || !c.grounded || c.hero === "dummy") { if (v) v.stepPh = undefined; continue; }
          const ph = an.phase, marks = an.contactsOf(an.clipName), sp2 = Math.hypot(c.vel.x, c.vel.z);
          if (v.stepPh !== undefined && marks.length && sp2 > 2.5) {
            const n = crossed(v.stepPh, ph, marks).length;
            if (n) { if (c.id === player.id) for (let i = 0; i < n; i++) snd.footstep({ own: true, hero: c.hero }); else snd.footstep({ pos: c.pos, tier: 3, hero: c.hero }); }
          }
          v.stepPh = ph;
        }
        for (const e of events) {
          const oc = world.combatants.find((x) => x.id === e.owner);
          // clarão no ponto do impacto: tiro que acerta precisa aparecer (golpes de perto já têm o próprio efeito)
          if (oc && e.kind === "hit" && e.data.at && !["melee", "granada"].includes(String(e.data.tag))) { const q = e.data.at as { x: number; y: number; z: number }; const tg = world.combatants.find((x) => x.id === e.data.target); tracers.flash(q.x, q.y > 0.1 ? q.y : (tg ? tg.pos.y + tg.height * 0.55 : 1), q.z, oc, Math.min(2.2, 0.8 + ((e.data.amount as number) ?? 0) / 60)); }
          if (oc) {
            const own = oc.id === player.id;
            if (e.kind === "emote") { const em = emoteDe(e.data.id); if (em && !(own && performance.now() - emoteLocalAt < 2500)) tocarEmote(oc, em); }
            else if (e.kind !== "hit" || e.owner !== oc.id) { const ve = views.get(oc.id); if (ve?.emote && world.time - ve.emote.since > 0.25 && !PASSIVE_FX.has(e.kind)) { ve.inst.anim?.cancelOver(0.15); ve.emote = undefined; } } // atacar ou usar poder interrompe a dança
            if (e.kind === "flightStart") flyers.add(oc.id); else if (e.kind === "flightEnd") { flyers.delete(oc.id); snd.stopLoop(oc.id); }
            else if (e.kind === "optimus_truck_on") trucks.add(oc.id); else if (e.kind === "optimus_truck_off") { trucks.delete(oc.id); snd.stopLoop("truck" + oc.id); }
            for (const so of soundsForEvent(oc.hero, e.kind, e.data)) {
              const d = Math.hypot(oc.pos.x - player.pos.x, oc.pos.z - player.pos.z), enemy = oc.team !== player.team;
              // P1: habilidades/ultimates do jogador · P2: tiros e golpes dele e ameaças inimigas perto · P3: o resto (bots, aliados)
              const tier = own ? (so.ability || so.p1 ? 1 : 2) : (enemy && (so.ability || so.p1) && d < 25 ? 2 : 3);
              snd.play(so.slot, { own, pos: { x: oc.pos.x, y: oc.pos.y + 1.2, z: oc.pos.z }, tier });
            }
          }
          if (e.kind === "hit" && e.owner === player.id) { const amt = e.data.amount as number; if (amt >= 45) snd.play("shared/hit_crit", { own: true, tier: 1 }); else snd.play("shared/hit_normal", { own: true }); vibrar("acerto"); if (amt >= 45) { cam.shake = Math.max(cam.shake, Math.min(0.3, amt / 220)); cam.fovKick = Math.max(cam.fovKick, Math.min(3, amt / 40)); } }
          else if (e.kind === "bastiao_bounce" && e.owner === player.id) { cam.shake = Math.max(cam.shake, 0.12); }
          else if (e.kind === "bastiao_ult_hit" && e.owner === player.id) { cam.shake = Math.max(cam.shake, 0.4); }
          else if ((e.kind === "bastiao_slam" || e.kind === "bastiao_discharge") && e.owner === player.id) { cam.shake = Math.max(cam.shake, e.kind === "bastiao_slam" ? 0.5 : 0.3); }
          else if (e.kind === "bastiao_shatter" && e.owner === player.id) { cam.shake = Math.max(cam.shake, 0.35); }
          else if (e.kind === "colosso_slam" || e.kind === "colosso_finisher" || e.kind === "colosso_vslam" || e.kind === "colosso_wall" || e.kind === "colosso_roar") {
            // tremor de pancada do Hulk: forte para quem bate, e cai com a distância para quem está por perto
            const at = (e.data.at as { x: number; z: number } | undefined) ?? player.pos, d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
            const base = e.kind === "colosso_slam" ? 0.8 : e.kind === "colosso_roar" ? 0.6 : 0.55, mine = e.owner === player.id;
            const k = mine ? base : base * Math.max(0, 1 - d / 28);
            if (k > 0.05) { cam.hit(Math.min(1, k), mine && e.kind === "colosso_slam" ? 6 : 0); if (mine || d < 12) sfx.boom(); }
          }
          else if (e.kind === "orb" && e.owner === player.id) sfx.orb();
          else if (e.kind === "death") { const by = e.data.by === player.id; if (by) { sfx.kill(); vibrar("abate"); } }
          else if (e.kind === "hitstop") { cam.shake = Math.max(cam.shake, 0.4); sfx.boom(); }
                    else if (e.kind === "boss_warn") { const c = e.data.center as { x: number; z: number }; addWarn(c.x, c.z, e.data.radius as number, e.data.duration as number); }
          else if (e.kind === "boss_strike") {
            const c = e.data.center as { x: number; z: number }, r = e.data.radius as number;
            addBlast(c.x, c.z, r);
            const d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z); if (d < 14) { cam.shake = Math.max(cam.shake, 0.4 * (1 - d / 14)); sfx.boom(); }
          }
          else if (e.kind === "boss_fury") { const bv = views.get(e.owner); if (bv && !bv.fury) { bv.fury = furyBoss(bv.inst); cam.shake = Math.max(cam.shake, 0.5); } }
        }
        // habilidades sem arquivo na Fase 1 mantêm o som procedural antigo; as que tocaram um arquivo próprio não empilham
        if (!snd.recentOwn(0.25)) for (const k of abFired) sfx.ability(k);
        // motor do Optimus em laço enquanto ele é caminhão; para ao voltar a robô ou morrer
        for (const id of [...trucks]) {
          const tc = world.combatants.find((x) => x.id === id);
          if (!tc || !tc.alive) { trucks.delete(id); snd.stopLoop("truck" + id); continue; }
          snd.startLoop("truck" + id, "optimus/truck_loop", { own: id === player.id, pos: tc.pos, tier: id === player.id ? 2 : 3 });
        }
        // propulsores em laço: um por voador, seguindo o corpo; para ao morrer
        for (const id of [...flyers]) {
          const fc = world.combatants.find((x) => x.id === id);
          if (!fc || !fc.alive) { flyers.delete(id); snd.stopLoop(id); continue; }
          snd.startLoop(id, "armadura/thruster_loop", { own: id === player.id, pos: fc.pos, tier: id === player.id ? 2 : 3 });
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
      world.magnetismoLocal = prefs.magnetismo;
      camera.updateMatrixWorld(); projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projView);
      const tB = performance.now();
      const hide = new Set(views.keys());
      for (const c of world.combatants) {
        let v = views.get(c.id);
        if (v && c.hero !== "dummy" && v.hero !== c.hero) { v.tag.remove(); v.visual.dispose(); fxRoot.remove(v.vroot); v.sil?.geometry.dispose(); disposeAura(v.aura); (v.sil?.material as THREE.Material | undefined)?.dispose(); scene.remove(v.inst.pivot); v.inst.dispose(); views.delete(c.id); v = undefined; }
        if (c.cls) continue;
        if (c.hero === "dummy") {
          const m = dummyMeshes.get(c.id); if (!m) continue;
          const ud = m.userData as { tag: HTMLDivElement; fill: HTMLElement; st: HTMLElement; last: string; dead?: number; rise?: number };
          // cai para trás ao ser derrubado e volta de pé, crescendo do chão, quando o alvo renasce
          if (!c.alive) { ud.dead = Math.min(1.5, (ud.dead ?? 0) + dt); ud.rise = 0; }
          else if ((ud.dead ?? 0) > 0) { ud.rise = 0.4; ud.dead = 0; } else ud.rise = Math.max(0, (ud.rise ?? 0) - dt);
          const fall = c.alive ? 0 : Math.min(1, (ud.dead ?? 0) / 0.35), grow = c.alive ? 1 - (ud.rise ?? 0) / 0.4 : 1;
          m.visible = !ended && (c.alive || (ud.dead ?? 0) < 1.5);
          m.position.set(c.pos.x, c.pos.y + c.height / 2 - fall * c.height * 0.38, c.pos.z); m.rotation.x = -fall * 1.45; m.scale.setScalar(Math.max(0.05, grow));
          const info = match.dummyInfo(c.id);
          const txt = info ? `Dano ${info.total} · DPS ${info.dps}` : "";
          if (txt !== ud.last) { ud.last = txt; ud.st.textContent = txt; }
          const sp = toScreen(c.pos.x, c.pos.y + c.height + 0.5, c.pos.z);
          ud.tag.style.display = c.alive && sp.on && !ended ? "" : "none"; ud.tag.style.transform = `translate(${sp.x}px,${sp.y}px) translate(-50%,-100%)`; ud.fill.style.transform = `scaleX(${clamp(c.hp / c.maxHp, 0, 1)})`;
          continue;
        }
        if (!v) continue;
        hide.delete(c.id);
        // morte: o corpo fica 1,8 s no chão tocando o clipe `death` antes de sumir
        const dan = v.inst.anim;
        if (c.alive) v.dyingT = -1;
        else if (v.dyingT < 0 && dan?.has("death") && !ended) { v.dyingT = 0; v.brain.onDeath(dan); }
        if (v.dyingT >= 0) v.dyingT += dt;
        const dying = v.dyingT >= 0 && v.dyingT < 1.8 && !!dan && !ended;
        const showBody = c.alive || ended || dying;
        v.inst.pivot.visible = showBody;
        v.vroot.visible = showBody && !ended; // efeitos somem com o corpo (e no pódio); abaixo eles continuam rodando para acabar sozinhos
        if (dying && !c.alive) {
          const { pitch: _a, roll: _b, spin: _c, flip: _d, ...sp } = locoPose(c, t); void _a; void _b; void _c; void _d;
          v.inst.pivot.rotation.set(0, c.yaw + Math.PI, 0);
          v.poser.pose(sp as PoseSpec, dt, 0);
          if (!paused) v.visual.update(c, events, dt, t);
          v.tag.style.display = "none"; continue;
        }
        if (!showBody) { if (!paused) v.visual.update(c, events, dt, t); v.tag.style.display = "none"; continue; }
        if (!ended) {
          const rc = rp(c); v.inst.pivot.position.set(rc.x, rc.y, rc.z);
          const p = v.visual.pose?.(c, t, dt) ?? null;
          const base = p ?? locoPose(c, t);
          const { pitch: pp = 0, roll = 0, spin = 0, flip = 0, ...spec } = base;
          const lo = stepLoco(v.loco, c, dt); // diagonal, pulo e pouso (só visual)
          applyLoco(spec as Spec, v.loco, c, !!v.inst.anim?.has(GROUP));
          // animações do Mixamo: máquina de estados (base) + sobreposição de ataque (tronco e braços); sem elas vale a pose procedural
          const an = v.inst.anim, sp0 = isSpecial(c), drive = !!an && sp0 && v.brain.drives(an, c), special = sp0 && !drive; // `drive`: esquiva/balanço do Aranha tocam clipes do Mixamo
          if (an) {
            for (const e of events) {
              if (e.owner === c.id) {
                v.brain.onEvent(an, c.hero, e.kind, t, e.data);
                if (FLASH_EV.has(e.kind) && v.inst.rig.handR) { v.inst.rig.handR.getWorldPosition(_fp); flash.fire(_fp, FLASH_COR[c.hero] ?? "#fff", e.kind === "beamStart" ? 1.1 : 0.7); }
                if (c === player && FLASH_EV.has(e.kind)) cam.recoil();
              }
              else if (e.kind === "hit" && e.data.target === c.id && !sp0) v.brain.onHurt(an, ((e.data.amount as number) ?? 0) / c.maxHp, t);
            }
            const inp = world.inputOf(c.id); v.brain.update(an, c, v.loco, dt, t, special, inp?.aim.y ?? 0, inputBusy(inp), p?.arms ?? 0);
          }
          const yawOff = an && !special ? v.brain.yawOffset : c.grounded && !special ? lo.yawOffset : 0;
          v.inst.pivot.rotation.set(drive ? pp : pp + flip, c.yaw + Math.PI + (drive ? 0 : spin) + yawOff, (drive && !(c.kit as { zip?: { active: boolean } | null }).zip?.active ? 0 : roll) + (an && !special ? v.brain.roll : 0)); // no balanço a inclinação para o lado vem da pose do herói
          // esqueleto e mixer só no ritmo que o combatente merece (ver `frustum` acima); o jogador e quem a câmera segue animam todo quadro
          let passo = dt;
          if (c !== viewed && c !== player) {
            cullSph.center.set(c.pos.x, c.pos.y + 1, c.pos.z); cullSph.radius = 3;
            const dx = c.pos.x - camera.position.x, dz = c.pos.z - camera.position.z;
            const cada = !frustum.intersectsSphere(cullSph) ? 1 / 10 : dx * dx + dz * dz > 400 ? 1 / 30 : 0;
            if (cada) { const acc = (poseAcc.get(c.id) ?? 0) + dt; if (acc < cada) { poseAcc.set(c.id, acc); passo = 0; } else { poseAcc.set(c.id, 0); passo = acc; } }
          }
          if (passo > 0) v.poser.pose(spec as PoseSpec, passo, Math.sin(t * 1.7));
          if (c === player) { const tr = (window as unknown as { __arenaTrace?: unknown[] }).__arenaTrace; if (tr) tr.push({ t: +t.toFixed(3), ...probeBody(v.inst, c, v.brain) }); }
          v.inst.pivot.userData.camDist = c === viewed ? Math.hypot(camera.position.x - c.pos.x, camera.position.y - (c.pos.y + 1.2), camera.position.z - c.pos.z) : undefined; // a capa do Thor some perto da câmera
          if (!paused) v.visual.update(c, events, dt, t);
        } else if (!paused) v.visual.update(c, events, dt, t); // fim de partida: termina os efeitos em andamento (não ficam presos no ar)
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
      for (const id2 of hide) { const v = views.get(id2); if (!v) continue; v.tag.remove(); v.visual.dispose(); fxRoot.remove(v.vroot); v.sil?.geometry.dispose(); disposeAura(v.aura); (v.sil?.material as THREE.Material | undefined)?.dispose(); scene.remove(v.inst.pivot); v.inst.dispose(); views.delete(id2); }
      for (const [id2, m] of dummyMeshes) if (!world.combatants.some((c) => c.id === id2)) { (m.userData as { tag: HTMLDivElement }).tag.remove(); scene.remove(m); dummyMeshes.delete(id2); }

      // orbes e ponto
      if (!ended) { arena.syncPedestals(match.orbs, world.time, dt); syncObj(world.time); arena.setPortals(match.waveSpawn); }
      const tC = performance.now();
      if (!ended) minions.update(world.combatants, t, world.time, camera); else minions.update([], t, world.time, camera);
      const tD = performance.now();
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
      poeira.update(dt); flash.update(dt);
      cam.tick(dt, viewed);
      let camAxes: { fwdA: { x: number; y: number; z: number }; rt: { x: number; z: number } } | null = null;
      if (!ended) {
        if (specActive && viewed !== player) { im.yaw = viewed.yaw; im.pitch = -0.12; }
        camAxes = cam.place({ dt, viewed, player, pos: rp(viewed), yaw: im.yaw, pitch: im.pitch, paused, specActive, phase: match.phase, phaseT: match.phaseT });
        // câmera de depuração para os scripts de verificação (nunca definida no jogo): órbita em torno do jogador, yaw relativo à mira
        const dbgCam = (window as unknown as { __arenaCamDbg?: { yaw: number; dist: number; h: number } }).__arenaCamDbg;
        if (dbgCam) {
          const a = im.yaw + dbgCam.yaw, p = rp(viewed);
          camera.position.set(p.x + Math.sin(a) * dbgCam.dist, p.y + dbgCam.h, p.z + Math.cos(a) * dbgCam.dist); camera.lookAt(p.x, p.y + 1.0, p.z);
        }
        if (camAxes && specActive && isSpecRole && freeCam) {
          const { fwdA, rt } = camAxes;
          // câmera livre aérea: WASD + mouse, Shift acelera
          const B = state.current.binds, sp = (im.down.has("ShiftLeft") ? 34 : 15) * dt;
          const f = (isHeld(B, "forward", im.down) ? 1 : 0) - (isHeld(B, "back", im.down) ? 1 : 0), r = (isHeld(B, "right", im.down) ? 1 : 0) - (isHeld(B, "left", im.down) ? 1 : 0);
          fc.x += (fwdA.x * f + rt.x * r) * sp; fc.y = Math.max(1.5, fc.y + fwdA.y * f * sp); fc.z += (fwdA.z * f + rt.z * r) * sp;
          camera.position.set(fc.x, fc.y, fc.z); camera.lookAt(fc.x + fwdA.x * 10, fc.y + fwdA.y * 10, fc.z + fwdA.z * 10);
        }
      }

      // fim de partida: depois de 2,6 s mostra o pódio
      if (match.phase === "over") {
        if (!ended) { ended = true; overT = 0; document.exitPointerLock?.(); flyers.clear(); trucks.clear(); snd.stopAllLoops(); setMomento(momentoFinal(match.summary())); }
        overT += Math.min(0.05, raw); // relógio real: a câmera lenta não pode esticar a espera pelo pódio
        fimSlow = summaryShown ? 1 : 1 - 0.82 * Math.min(1, overT / 0.35);
        if (overT > 3.2 && !summaryShown) {
          summaryShown = true; const s = match.summary(); setMomento(null);
          if (cfg.mode !== "treino") { const me = s.rows.find((r) => r.id === match.me.id); if (me) void registrarPartida({ venceu: s.result === "win", abates: me.kills, mortes: me.deaths, onda: s.wave ?? 0 }); } // perfil público; só com conta
          if (cfg.mode === "horda") { const r = nextRecord(loadRecord(), s.wave ?? 0, s.kills ?? 0); saveRecord(r.record); s.record = { ...r.record, newWave: r.newWave, newKills: r.newKills }; }
          buildPodium(s); setSummary(s); setCorte((k) => k + 1); snd.playMusic(trilhaFinal(s), 1.5);
        }
      }
      if (podiumBuilt) {
        podiumT += dt;
        const { x: px, z: pz, yaw: py } = podiumSpot, psn = Math.sin(py), pcs = Math.cos(py);
        camera.fov = 38; camera.updateProjectionMatrix();
        const orbit = Math.sin(podiumT * 0.35) * 0.9;
        if (podiumCrown) { podiumCrown.position.y = 2.2 + Math.sin(podiumT * 2) * 0.05; podiumCrown.rotation.y = podiumT * 0.8; }
        camera.position.set(px + orbit * pcs + 8.5 * psn, 1.7, pz - orbit * psn + 8.5 * pcs); camera.lookAt(px, 1.15, pz);
        // cada cartão da tela final fica embaixo do seu herói: projeta o pé dele e só move o cartão na horizontal (transform)
        camera.updateMatrixWorld(); const cw = renderer.domElement.clientWidth, ch = renderer.domElement.clientHeight;
        for (const slot of podiumSlots) {
          let el = podiumCards.get(slot.id);
          if (!el || !el.isConnected) { el = document.querySelector<HTMLElement>(`[data-pid="${slot.id}"]`) ?? undefined; if (el) podiumCards.set(slot.id, el); }
          if (el) { _pv.set(slot.x, 0.4, slot.z).project(camera); el.style.setProperty("--px", `${((_pv.x * 0.5 + 0.5) * cw).toFixed(1)}px`); }
          // o nome flutua em cima da cabeça (a coroa do MVP fica um pouco acima)
          let tg = podiumTags.get(slot.id);
          if (!tg || !tg.isConnected) { tg = document.querySelector<HTMLElement>(`[data-ptag="${slot.id}"]`) ?? undefined; if (tg) podiumTags.set(slot.id, tg); }
          // o Hulk é bem mais alto: a placa sobe junto, senão cobre o rosto
          if (tg) { _pv.set(slot.x, (slot.rows.mvp ? 3.05 : 2.55) + (world.combatants.find((x) => x.id === slot.id)?.hero === "colosso" ? 0.9 : 0), slot.z).project(camera); tg.style.setProperty("--px", `${((_pv.x * 0.5 + 0.5) * cw).toFixed(1)}px`); tg.style.setProperty("--py", `${((-_pv.y * 0.5 + 0.5) * ch).toFixed(1)}px`); }
        }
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
            // vencedor: um dos 2 clipes de vitória (alterna a cada repetição); perdedor: um dos 3 de derrota, que termina e segura a última pose
            const nomeP = slot.won ? `podio_vitoria_${slot.ci}` : `podio_derrota_${slot.ci}`;
            if (pan.has(nomeP)) {
              if (slot.nextAt === 0 || (slot.won && t >= slot.nextAt)) {
                if (slot.nextAt !== 0) slot.ci = (slot.ci + 1) % 2;
                const nm = slot.won ? `podio_vitoria_${slot.ci}` : nomeP;
                pan.setBase(nm, { fade: 0.3, restart: true });
                slot.nextAt = t + (slot.won ? (nm.endsWith("_0") ? 4.5 : 8.5) + 1.5 + (slot.lx + 5) * 0.2 : 1e9);
              }
            } else {
              if (slot.nextAt === 0) { pan.setBase(slot.won ? "combat_idle" : pan.has("defeat") ? "defeat" : "idle", { fade: 0.2 }); }
              if (t >= slot.nextAt) { if (slot.won) pan.playOver("victory", { mask: "all", fadeIn: 0.25, fadeOut: 0.4 }); slot.nextAt = t + (slot.won ? 4.5 + (slot.lx + 5) * 0.3 : 99); }
            }
          }
          v.poser.pose(spec as PoseSpec, dt, Math.sin(t * 1.7));
          v.inst.pivot.rotation.y = py - slot.lx * 0.05;
        }
      }

      arena.update(dt, t); ambiente.update(dt, t);
      pads?.setAlpha(podiumBuilt || ended ? 0 : match.phase === "countdown" ? 1 : match.phase === "live" ? Math.max(0, 1 - match.phaseT / 5) : 0);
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
      camera.getWorldDirection(sndFwd);
      snd.setListener(camera.position, sndFwd);
      snd.setHealth(player.alive ? player.hp / Math.max(1, player.maxHp) : 1);
      renderer.info.reset(); // autoReset desligado: o contador soma todas as passadas do quadro (sombra, bloom, cena)
      if (shadowTick++ % gfx.sombraACada === 0) renderer.shadowMap.needsUpdate = true;
      const tE = performance.now();
      tracers.update(world, paused ? 0 : dt);
      if (bg) { /* aba escondida: nada a desenhar */ } else if (bloom) bloom.render(); else renderer.render(scene, camera);
      const tF = performance.now();
      tm.a += tB - tA; tm.b += tC - tB; tm.c += tD - tC; tm.d += tE - tD; tm.e += tF - tE; tm.n++;

      frames++; fpsT += dt;
      if (fpsT >= 0.5) {
        const fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
        if (tm.n) { const k = 1 / tm.n; api.perf.ms = { sim: +(tm.a * k).toFixed(2), corpos: +(tm.b * k).toFixed(2), multidao: +(tm.c * k).toFixed(2), resto: +(tm.d * k).toFixed(2), desenho: +(tm.e * k).toFixed(2) }; tm.a = tm.b = tm.c = tm.d = tm.e = tm.n = 0; }
        api.perf.fps = fps; api.perf.samples.push(fps); if (api.perf.samples.length > 600) api.perf.samples.shift(); api.perf.min = Math.min(api.perf.min, fps);
        if (fpsEl.current) fpsEl.current.textContent = gnet ? `${fps} FPS · ${gnet.label()}` : `${fps} FPS`;
      }
      hud.flush(dt, ui, match, paused, specActive && viewed !== player ? viewed : undefined); // interface a ~15 Hz ou na hora quando há eventos
    };
    raf = requestAnimationFrame(loop);
    // partida online: quem dá alt-tab (aba escondida) não pode derrubar a partida dos outros. O requestAnimationFrame para, mas um Worker
    // não é congelado: ele bate o relógio e o jogo segue simulando e falando com a rede (o anfitrião continua servindo os convidados).
    let bgWorker: Worker | null = null;
    if (gnet) {
      try {
        const url = URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),16)"], { type: "text/javascript" }));
        bgWorker = new Worker(url); URL.revokeObjectURL(url);
        bgWorker.onmessage = () => { if (document.hidden && alive) loop(performance.now(), true); };
      } catch { bgWorker = null; }
    }

    const stopGc = hud.startGc();

    return () => {
      bgWorker?.terminate(); alive = false; ended = true; cancelAnimationFrame(raf); ro.disconnect(); stopGc();
      snd.stopAllLoops();
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", tabOff);
      canvas.removeEventListener("contextmenu", noMenu); canvas.removeEventListener("mousedown", md); window.removeEventListener("mouseup", mu); window.removeEventListener("mousemove", mm);
      document.removeEventListener("pointerlockchange", plc); document.removeEventListener("visibilitychange", vis);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      for (const v of views.values()) { v.visual.dispose(); v.inst.dispose(); }
      for (const m of dummyMeshes.values()) m.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) { x.geometry.dispose(); (x.material as THREE.Material).dispose(); } });
      tracers.dispose(); zonas?.dispose(); minions.dispose(); ambiente.dispose(); pads?.dispose(); flash.dispose(scene); poeira.dispose(scene); arena.dispose(); noise.dispose(); canvas.removeEventListener("webglcontextlost", aoPerderGpu); canvas.removeEventListener("webglcontextrestored", aoVoltarGpu); bloom?.dispose(); bloom = null; renderer.dispose(); canvas.remove();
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
      {snap && !summary && !momento && <Hud snap={snap} cfg={{ ...cfg, hero: snap.hero }} kills={kills} banners={banners} alerts={alerts} pops={pops} pad={pad} binds={binds} tab={tab} onReplay={morte ? () => setMorte((m) => (m ? { ...m, fechada: false } : m)) : undefined} />}
      <div className="ar-orbtip" ref={tipEl} hidden aria-hidden="true" />
      <span className="ar-fps" ref={fpsEl} aria-hidden="true" hidden={!showFps} />
      {roda !== null && <RodaGestos sel={roda} onUsar={() => undefined} onFechar={() => undefined} />}
      {rodaToque !== null && <RodaGestos livre sel={rodaToque} onSel={setRodaToque} onUsar={(i) => { setRodaToque(null); ctl.current?.emote(i); }} onFechar={() => setRodaToque(null)} />}
      {netWait && (
        <div className="ar-netwait" role="status">
          <div style={{ display: "grid", gap: "0.8rem", justifyItems: "center", textAlign: "center", padding: "1rem" }}>
            <span>Conectando à partida…</span>
            {netLento && <><small style={{ font: "600 1rem Rajdhani, sans-serif", letterSpacing: "0.02em", textTransform: "none", opacity: 0.75 }}>O anfitrião ainda não respondeu. Se ele saiu ou a internet caiu, você pode voltar ao lobby.</small><button type="button" className="ar-btn" onClick={onExit}><span>Voltar ao lobby</span></button></>}
          </div>
        </div>
      )}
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
        <div className="ux-spec" role="status">
          <Eye size={20} aria-hidden="true" />
          <div>
            <small>{spec.papel === "espectador" ? "Você está assistindo" : "Você caiu"}</small>
            <b>{spec.modo === "livre" ? "Câmera livre" : spec.nome}</b>
            <small>{spec.modo === "livre" ? "WASD + mouse · Shift acelera · C volta aos jogadores" : `A / D ou clique para trocar${spec.papel === "espectador" ? " · C câmera livre" : ""}`}</small>
          </div>
          {spec.papel === "espectador" && room && <button type="button" onClick={() => ctl.current?.pause()}><Users size={16} aria-hidden="true" /> Entrar em um time</button>}
        </div>
      )}
      {touchMode && snap && !summary && !spec && snap.phase !== "over" && (
        <TouchControls
          hero={snap.hero}
          abilities={snap.abilities.map((a) => ({ ...a, nome: hero.habilidades.find((x) => x.key === a.key)?.nome ?? "" }))}
          ult={snap.ult} onPause={() => ctl.current?.pause()} hidden={paused && !ajustandoToque}
          editing={ajustandoToque} onDoneEditing={() => setAjustandoToque(false)}
          onGestos={() => setRodaToque(-1)}
          corpo={!!HEROES[snap.hero]?.alcanceCorpo}
          treino={cfg.mode === "treino" ? { onUlt: () => ctl.current?.treino("ult") } : undefined}
        />
      )}
      {lockHint && !paused && !summary && snap?.phase !== "over" && !pad && <button type="button" className="ar-lockhint" onClick={resume}>Clique na tela para capturar o mouse</button>}
      {paused && !ajustandoToque && !summary && room && (
        <EscMenu
          cfg={cfg} room={{ ...room, onFinalizar: () => ctl.current?.finalizar() }} heroAtual={snap?.hero ?? cfg.hero} binds={binds} onBinds={(b) => { setBinds(b); saveBindings(b); }}
          onResume={resume} onExit={room?.onSair ?? onExit} opcoes={opcoes}
        />
      )}
      {paused && !ajustandoToque && !summary && !room && (
        <PauseMenu
          cfg={cfg} binds={binds} onBinds={(b) => { setBinds(b); saveBindings(b); }}
          onResume={resume} onExit={onExit} onRematch={onRematch} opcoes={opcoes}
          treino={cfg.mode === "treino" ? { hero: snap?.hero ?? cfg.hero, infinito: snap?.infinito ?? true, onHero: (h) => ctl.current?.trocarHeroi(h), onUlt: () => ctl.current?.treino("ult"), onInf: () => ctl.current?.treino("inf") } : undefined}
        />
      )}
      {momento && !summary && <FimMomento momento={momento} />}
      {summary && <SummaryView summary={summary} view={view} onView={setView} onRematch={onRematch} onExit={onExit} />}
    </div>
  );
}

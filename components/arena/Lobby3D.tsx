"use client";

import { useEffect, useRef } from "react";
import { EMOTE_LOBBY_BASE } from "@/lib/arena/emotes";
import * as THREE from "three";
import type { GameModeId, HeroId } from "@/lib/arena/core/types";
import { DEFAULT_MAP, layoutFor } from "@/lib/arena/core/maps";
import { buildArena, type ArenaScene } from "@/lib/arena/render/ArenaScene";
import { HEROES } from "@/lib/arena/heroes";
import { HeroPhoto } from "./HeroPhoto";
import { instantiateHero, type HeroInstance } from "@/lib/arena/render/AssetPipeline";
import { placeProps } from "@/lib/arena/render/lobbyPoses";
import { capeSimDe } from "@/lib/arena/render/capeSim";
import { LobbyActor } from "@/lib/arena/render/lobbyAnim";
import { buildStage } from "@/lib/arena/render/StageScene";

/** Uma vaga do palco do esquadrão (4 pedestais). hero = null → vaga livre com botão "+". */
export interface SlotView { key: string; /** id do usuário (para gestos sincronizados) */ uid?: string; hero: HeroId | null; team: "a" | "b" | "ffa" | "coop"; nome: string; host: boolean; ready: boolean; you: boolean; bot: boolean; /** Sem sala: esconde "aguardando". */ offline?: boolean; /** Perfil que abre ao clicar no nome (só jogadores de verdade). */ username?: string }
interface Props { /** Dança da roda de gestos pedida pelo jogador (vaga e instante): toca no seu herói e avisa a sala. */ emoteReq?: { i: number; n: number } | null; onGesto?: (g: number) => void; gesto?: { de: string; g: number; n: number } | null; perfil?: boolean; /** Algo (Opções, modos, social) cobre a tela: o palco desenha a 10 quadros por segundo. */ coberto?: boolean; heroId: HeroId; squad?: SlotView[] | null; onSlot?: (i: number) => void; onRemove?: (i: number) => void; onPerfil?: (s: SlotView) => void; onReady?: () => void; onFps?: (fps: number) => void; /** Modo escolhido: o fundo do palco é o mapa dele. */ modo?: GameModeId; /** Nome gigante ao fundo; sem valor, usa o nome do herói. */ titulo?: string }
/** Coroa dourada do líder da sala (vetor, sem emoji). */
export function Coroa({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 24" aria-label="Líder da sala" role="img">
      <path d="M2 20L5 6l7 7 4-10 4 10 7-7 3 14z" fill="#ffc21a" stroke="#7a5200" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="2" y="20" width="28" height="3" fill="#ffd95e" stroke="#7a5200" strokeWidth="1.2" />
      <circle cx="5" cy="6" r="1.8" fill="#fff3c0" /><circle cx="16" cy="3" r="1.8" fill="#fff3c0" /><circle cx="27" cy="6" r="1.8" fill="#fff3c0" />
    </svg>
  );
}
interface Squad { key: string; hero: HeroId; inst: HeroInstance; actor: LobbyActor }
// você no centro (índice 0), os outros três ao redor
/** Ponto (x, z) do mapa onde o palco "fica em pé" para cada modo e, no terceiro valor, para onde a câmera olha (giro em radianos; 0 = para -z).
 * Cada ponto fica num espaço aberto com vários planos de profundidade (a lente é estreita: parede colada na frente vira cenário chapado). */
const ANCHOR: Partial<Record<GameModeId, [number, number, number?, number?]>> = { horda: [2, 3], treino: [0, 14], dominacao: [-17, 1, -Math.PI / 2], caos: [-5, 1, 0], duelo: [-6, 13, 0], arena2v2: [-2, -5, Math.PI] };
// grupo compacto e escalonado em arco: você na frente, os outros um pouco atrás, cada um numa profundidade
// simétrico em torno de x = 0: a fila inteira fica centralizada na tela (antes ia de -2,3 a 4,3 e o primeiro herói saía do quadro)
const SLOT_X = [-1.15, 1.15, -3.45, 3.45];
const SLOT_Z = [0.5, 0.5, -0.5, -0.5];
/** Em retrato (celular em pé) os pedestais ficam mais juntos: a câmera chega perto e cada herói aparece maior. */
const SLOT_XP = [-0.9, 0.9, -2.7, 2.7];
const SLOT_ZP = SLOT_Z;
const TEAM_COLOR: Record<SlotView["team"], number> = { a: 0x2f7bff, b: 0xff4057, ffa: 0x2fe6ff, coop: 0x2fe6ff };
interface Current { id: HeroId; inst: HeroInstance; actor: LobbyActor }

const FOV = 30;

/** Palco cinematográfico em tela cheia: cenário real, herói grande visto de baixo, nome gigante atrás dele. */
export function Lobby3D({ emoteReq, onGesto, gesto, perfil = false, coberto = false, heroId, squad, onSlot, onRemove, onPerfil, onReady, onFps, titulo, modo }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setHero: (id: HeroId) => void; setModo: (m: GameModeId) => void; setTitulo: (t?: string) => void; setSquad: (s: SlotView[] | null) => void; setPerfil: (on: boolean) => void; playEmote: (i: number) => void; playFor: (uid: string, g: number) => void } | null>(null);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);
  const squadRef = useRef<SlotView[] | null>(squad ?? null);
  const slotRef = useRef(onSlot);
  const perfilRef = useRef(onPerfil);
  const removeRef = useRef(onRemove);
  useEffect(() => { squadRef.current = squad ?? null; slotRef.current = onSlot; perfilRef.current = onPerfil; removeRef.current = onRemove; });
  const gestoRef = useRef(onGesto);
  useEffect(() => { gestoRef.current = onGesto; });
  useEffect(() => { if (gesto) api.current?.playFor(gesto.de, gesto.g); }, [gesto]);
  useEffect(() => { if (emoteReq) api.current?.playEmote(emoteReq.i); }, [emoteReq]);
  const readyRef = useRef(onReady);
  const fpsRef = useRef(onFps);
  const cobertoRef = useRef(coberto);
  useEffect(() => { readyRef.current = onReady; fpsRef.current = onFps; cobertoRef.current = coberto; });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    renderer.domElement.className = "ar-canvas";
    el.appendChild(renderer.domElement);

    const stage = buildStage(renderer);
    const heroGroup = new THREE.Group();
    stage.scene.add(heroGroup);

    // poeira em suspensão: partículas aditivas que sobem devagar, com a cor de destaque do herói
    const MOTES = 120;
    const moteGeo = new THREE.BufferGeometry();
    const moteP = new Float32Array(MOTES * 3), moteS = new Float32Array(MOTES * 3);
    for (let i = 0; i < MOTES; i++) {
      moteS[i * 3] = Math.random() * 6.28; moteS[i * 3 + 1] = 0.1 + Math.random() * 0.25; moteS[i * 3 + 2] = Math.random();
      moteP[i * 3] = (Math.random() - 0.5) * 6; moteP[i * 3 + 1] = Math.random() * 3.2; moteP[i * 3 + 2] = (Math.random() - 0.5) * 4 - 0.5;
    }
    moteGeo.setAttribute("position", new THREE.BufferAttribute(moteP, 3));
    const moteTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d")!; const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
    const moteMat = new THREE.PointsMaterial({ size: 0.07, map: moteTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, toneMapped: false });
    const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false; stage.scene.add(motes);

    // cursor: a cabeça do herói acompanha (relativo ao centro da tela)
    let curX = 0, curY = 0;
    const onCursor = (e: PointerEvent) => { const r = el.getBoundingClientRect(); curX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / (r.width || 1)) * 2 - 1)); curY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / (r.height || 1)) * 2 - 1)); };
    window.addEventListener("pointermove", onCursor);

    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
    const accent = new THREE.Color("#e5b654");
    const accentTo = new THREE.Color("#e5b654");
    const tmp = new THREE.Color();
    let camDist = 4.5;

    // Herói com ~75% da altura da tela; em retrato recua só o bastante para caber de lado e sobe no quadro.
    const fit = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const portrait = camera.aspect < 1;
      camDist = Math.max(2.4 / (2 * t), 1.9 / (2 * t * camera.aspect));
      camera.position.set(0, portrait ? 0.7 : 0.55, camDist);
      camera.lookAt(0, portrait ? 0.45 : 1.0, 0);
      camera.updateProjectionMatrix();
      const visW = 2 * t * (camDist + 3.6) * camera.aspect;
      stage.title.scale.setScalar(Math.min(1.6, (visW * 0.78) / 13));
      stage.title.position.set(0, portrait ? 2.5 : 2.0, -3.6);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();

    let drag = false, lastX = 0, yawOff = 0, yawVel = 0, idle = 0;
    const down = (e: PointerEvent) => { drag = true; downX = e.clientX; downY = e.clientY; lastX = e.clientX; yawVel = 0; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!drag) return; const d = e.clientX - lastX; lastX = e.clientX; yawOff += d * 0.011; yawVel = d * 0.011; idle = 0; };
    let downX = 0, downY = 0;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    // toque sem arrasto em cima de um herói: ele faz um gesto (o seu aparece para a sala toda)
    const poke = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      const hit = (o: THREE.Object3D) => ray.intersectObject(o, true).length > 0;
      if (squadOn) {
        members.forEach((m, i) => { if (m && hit(m.inst.pivot)) { const g = m.actor.play(); const sv = squadRef.current?.[i]; if (sv?.you) gestoRef.current?.(g); } });
      } else if (current && hit(current.inst.pivot)) { gestoRef.current?.(current.actor.play()); }
    };
    const up = (e?: PointerEvent) => { drag = false; if (e && e.type === "pointerup" && Math.hypot(e.clientX - downX, e.clientY - downY) < 6) poke(e); };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointercancel", up);

    let current: Current | null = null;
    let token = 0, pop = 1, firstFrame = false, slide = 1;

    // ---- palco do esquadrão: 4 pedestais luminosos, heróis lado a lado ----
    const squadGroup = new THREE.Group(); squadGroup.visible = false; stage.scene.add(squadGroup);
    const ped = SLOT_X.map((x, i) => {
      const g = new THREE.Group(); g.position.set(x, 0, SLOT_Z[i]);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.5, metalness: 0.4 }));
      base.position.y = 0.06;
      const ringM = new THREE.MeshBasicMaterial({ color: 0x2fe6ff, toneMapped: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.76, 64), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.13;
      const glowM = new THREE.MeshBasicMaterial({ color: 0x2fe6ff, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), glowM); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.125;
      g.add(base, ring, glow); squadGroup.add(g);
      return { g, ringM, glowM, base, ring, glow };
    });
    const slotX = [...SLOT_X], slotZ = [...SLOT_Z]; let slotPortrait = false;
    const members: (Squad | null)[] = [null, null, null, null];
    const tokens = [0, 0, 0, 0];
    const prontoAntes: (boolean | undefined)[] = [];
    let squadOn = false;
    const setSquad = (slots: SlotView[] | null) => {
      squadOn = !!slots;
      squadGroup.visible = squadOn; heroGroup.visible = !squadOn;
      if (!slots) { members.forEach((m, i) => { if (m) { squadGroup.remove(m.inst.pivot); m.inst.dispose(); members[i] = null; } }); return; }
      slots.slice(0, 4).forEach((s, i) => {
        // clicar em Pronto: o herói reage na hora (gesto único); a troca de herói já faz o seu pelo `intro` do ator
        if (s.ready && prontoAntes[i] === false) members[i]?.actor.play(2);
        prontoAntes[i] = !!s.ready;
        const col = TEAM_COLOR[s.team];
        ped[i].ringM.color.setHex(col); ped[i].glowM.color.setHex(col);
        const cur = members[i];
        if (!s.hero) { if (cur) { squadGroup.remove(cur.inst.pivot); cur.inst.dispose(); members[i] = null; } tokens[i]++; return; }
        if (cur && cur.key === s.key && cur.hero === s.hero) return;
        const my = ++tokens[i];
        void instantiateHero(s.hero, renderer.capabilities.getMaxAnisotropy()).then((inst) => {
          if (my !== tokens[i]) { inst.dispose(); return; }
          const old = members[i]; if (old) { squadGroup.remove(old.inst.pivot); old.inst.dispose(); }
          inst.pivot.position.set(slotX[i], 0.12, slotZ[i]); inst.pivot.scale.setScalar(0.01);
          squadGroup.add(inst.pivot);
          members[i] = { key: s.key, hero: s.hero as HeroId, inst, actor: new LobbyActor(inst, s.hero as HeroId, i) };
        });
      });
    };
    const proj = new THREE.Vector3();
    let bigK = 0; // 0..1: tem Hulk (1,3x) no grupo; a câmera recua e sobe um pouco para ele caber com a etiqueta acima da cabeça
    const place = (i: number, y: number) => {
      const el = tagRefs.current[i]; if (!el) return;
      proj.set(slotX[i], y, slotZ[i]).project(camera);
      const vis = proj.z < 1;
      const W = host.current?.clientWidth ?? 1, H = host.current?.clientHeight ?? 1;
      // a etiqueta nunca sobe para debaixo do menu do topo nem sai dos lados da tela
      const mx = camera.aspect < 1 ? 46 : 96; // em retrato as 4 etiquetas dividem uma tela estreita
      const px = Math.min(Math.max((proj.x * 0.5 + 0.5) * W, mx), Math.max(mx, W - mx));
      const top = Math.min(140, Math.max(88, H * 0.24)); // em celular deitado o menu do topo é mais baixo
      const py = Math.min(Math.max((-proj.y * 0.5 + 0.5) * H, top), Math.max(top, H - 20));
      el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
      el.style.visibility = squadOn && vis ? "visible" : "hidden";
    };

    let heroNow: HeroId = heroId, tituloNow: string | undefined;
    const setTitulo = (t?: string) => { tituloNow = t; stage.setTitle(t ?? HEROES[heroNow].nome); };
    const setHero = (id: HeroId) => {
      const my = ++token;
      accentTo.set(HEROES[id].cor);
      heroNow = id; stage.setTitle(tituloNow ?? HEROES[id].nome);
      instantiateHero(id, renderer.capabilities.getMaxAnisotropy()).then((inst) => {
        if (my !== token) { inst.dispose(); return; }
        if (current) { heroGroup.remove(current.inst.pivot); current.inst.dispose(); }
        heroGroup.add(inst.pivot);
        current = { id, inst, actor: new LobbyActor(inst, id) };
        pop = 0; slide = 0; yawOff = 0; yawVel = 0;
      });
    };
    // Perfil do herói: some o cenário e deixa o herói sobre o fundo colorido da tela (canvas transparente).
    const bg0 = stage.scene.background, fog0 = stage.scene.fog;
    const setPerfil = (on: boolean) => {
      stage.scene.background = on ? null : bg0;
      stage.scene.fog = on ? null : fog0;
      perfilOn = on;
      for (const c of stage.scene.children) {
        if (c === heroGroup || (c as THREE.Light).isLight) continue;
        c.visible = on ? false : (decor.includes(c) ? !backdrop : true);
      }
    };
    // Fundo: o mapa do modo escolhido, desenhado primeiro por uma câmera irmã deslocada até um ponto livre do mapa;
    // depois o palco (heróis, pedestais, nome gigante) vai por cima. O cenário antigo do palco só aparece sem mapa.
    const decor = stage.scene.children.filter((c) => !(c as THREE.Light).isLight && c !== heroGroup && c !== squadGroup && c !== stage.title);
    const bgCam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600);
    let backdrop: ArenaScene | null = null, perfilOn = false;
    const anchor = new THREE.Vector3(); let anchorYaw = 0; const yawQ = new THREE.Quaternion(), rel = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const setModo = (m: GameModeId) => {
      const layout = layoutFor(m, DEFAULT_MAP[m]);
      const next = buildArena(renderer, layout.id, layout);
      next.sun.castShadow = false;
      next.scene.environment = stage.env;
      backdrop?.dispose(); backdrop = next;
      const [ax, az, yaw = 0, ay = 0] = ANCHOR[m] ?? [0, 22]; anchor.set(ax, ay, az); anchorYaw = yaw;
      decor.forEach((c) => { c.visible = false; });
      renderer.toneMappingExposure = 1.0;
    };
    const playFor = (uid: string, g: number) => { members.forEach((m, i) => { if (m && squadRef.current?.[i]?.uid === uid) m.actor.play(g); }); };
    const playEmote = (i: number) => {
      const g = EMOTE_LOBBY_BASE + i;
      members.forEach((m, k) => { if (m && squadRef.current?.[k]?.you) { m.actor.play(g); gestoRef.current?.(g); } });
      if (current && !members.some((m) => m)) { current.actor.play(g); gestoRef.current?.(g); }
    };
    api.current = { setHero, setModo, setTitulo, setSquad, setPerfil, playFor, playEmote };

    const NO_VEL = new THREE.Vector3();
    let raf = 0, last = performance.now(), t = 0, frames = 0, fpsT = 0;
    (window as unknown as { __lobbyStats?: () => unknown }).__lobbyStats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, pixelRatio: renderer.getPixelRatio() });
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (cobertoRef.current && now - last < 100) return; // modal por cima: 10 quadros por segundo bastam (dt acumula, nada pula)
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; t += dt;
      accent.lerp(accentTo, 1 - Math.exp(-6 * dt));
      for (const m of stage.accentMats) m.color.copy(accent).multiplyScalar(1.7);
      tmp.copy(accent).lerp(new THREE.Color(0xffffff), 0.3);
      for (const r of stage.rims) r.color.copy(tmp);
      stage.update(dt, t);

      // Troca de herói: a câmera desliza de lado até centralizar.
      slide = Math.min(1, slide + dt * 1.8);
      const es = 1 - Math.pow(1 - slide, 3);
      if (squadOn) {
        // câmera recuada para caber os 4 pedestais; pedestais pulsam de leve
        const tt = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
        const portrait = camera.aspect < 1;
        if (portrait !== slotPortrait) {
          slotPortrait = portrait;
          const src = portrait ? SLOT_XP : SLOT_X;
          const srcZ = portrait ? SLOT_ZP : SLOT_Z;
          src.forEach((x, i) => { slotX[i] = x; slotZ[i] = srcZ[i]; ped[i].g.position.set(x, 0, srcZ[i]); const m = members[i]; if (m) m.inst.pivot.position.set(x, 0.12, srcZ[i]); });
        }
        const hasBig = squadRef.current?.some((q) => q?.hero === "colosso") ? 1 : 0;
        bigK += (hasBig - bigK) * Math.min(1, dt * 3);
        // celular deitado: o painel de ação cobre o terço direito da tela; a câmera recua e desliza para as 4 vagas caberem na parte livre (antes a 4ª ficava atrás do painel)
        const painelDireita = !portrait && el.clientHeight < 460 && el.clientWidth >= 600;
        const d = Math.max((portrait ? 7.4 : 10.6) / (2 * tt * camera.aspect), 4.4) * (1 + 0.28 * bigK) * (painelDireita ? 1.32 : 1);
        const deslocaX = painelDireita ? 0.3 * d * tt * camera.aspect : 0;
        camera.position.set(deslocaX + Math.sin(t * 0.13) * 0.5, (portrait ? 1.7 : 1.35) + 0.25 * bigK + Math.sin(t * 0.09) * 0.06, d); camera.lookAt(deslocaX, (portrait ? 0.45 : painelDireita ? 1.55 : 1.0) + 0.3 * bigK, 0);
        ped.forEach((p, i) => { p.glowM.opacity = 0.2 + 0.08 * Math.sin(t * 2 + i); });
        members.forEach((m, i) => {
          if (!m) return;
          // entrada com ease; o progresso é guardado à parte (somar dt na própria escala encolhia o herói em telas de 120+ Hz)
          const pp = Math.min(1, ((m.inst.pivot.userData.pop as number | undefined) ?? 0) + dt * 2.4); m.inst.pivot.userData.pop = pp;
          m.inst.pivot.scale.setScalar(Math.max(0.01, (1 - Math.pow(1 - pp, 3)) * 1.08));
          m.inst.pivot.rotation.y = -slotX[i] * 0.09 + Math.sin(t * 0.6 + i) * 0.05; // todos viram um pouco para o centro
          m.actor.lookAt(curX, curY); m.actor.update(dt, t + i * 3.7);
          placeProps(m.inst);
          capeSimDe(m.inst)?.update(dt, NO_VEL); // capa do Thor: tecido simulado também no lobby
        });
        for (let i = 0; i < 4; i++) { const hh = squadRef.current?.[i]?.hero; place(i, hh === "colosso" ? (painelDireita ? 2.75 : 3.05) : hh === "optimus" ? (painelDireita ? 2.4 : 2.65) : hh ? (painelDireita ? 2.25 : 2.45) : portrait ? 0.7 : 1.0); } // o Hulk tem 2,3 m: a etiqueta sobe junto; no celular deitado ela desce para não cobrir a barra do topo
      } else {
        // volta ao enquadramento do perfil (o modo esquadrão afasta a câmera e ela não voltava)
        camera.position.set((1 - es) * 0.9 + Math.sin(t * 0.13) * 0.45, (camera.aspect < 1 ? 0.7 : 0.55) + Math.sin(t * 0.09) * 0.05, camDist);
        camera.lookAt(0, camera.aspect < 1 ? 0.45 : 1.0, 0);
      }

      if (current && !squadOn) {
        pop = Math.min(1, pop + dt * 2.2);
        const e = 1 - Math.pow(1 - pop, 3);
        const { inst, actor } = current;
        if (!drag) { idle += dt; yawOff += yawVel; yawVel *= 0.92; if (idle > 2.5) yawOff *= 1 - Math.min(1, dt * 1.2); }
        inst.pivot.rotation.y = 0.3 + Math.sin(t * 0.5) * 0.1 + yawOff;
        // o Hulk tem ~2,5 m e a câmera do perfil enquadra ~2,4 m: sem reduzir, a cabeça saía da tela
        inst.pivot.scale.setScalar((0.92 + 0.08 * e) * (current.id === "colosso" ? 0.66 : 1));
        actor.lookAt(curX, curY); actor.update(dt, t);
        placeProps(inst);
        capeSimDe(inst)?.update(dt, NO_VEL);
      }

      // luz de contorno com a cor do herói e poeira subindo
      for (const r of stage.rims) r.color.set(0xffffff).lerp(accent, 0.55);
      moteMat.color.copy(accent).lerp(tmp.set(0xffffff), 0.35);
      for (let i = 0; i < MOTES; i++) {
        moteS[i * 3] += dt * 0.4; moteP[i * 3 + 1] += moteS[i * 3 + 1] * dt; moteP[i * 3] += Math.sin(moteS[i * 3]) * dt * 0.08;
        if (moteP[i * 3 + 1] > 3.4) moteP[i * 3 + 1] = 0;
      }
      moteGeo.attributes.position.needsUpdate = true;
      renderer.info.reset();
      if (backdrop && !perfilOn) {
        backdrop.update(dt, t);
        bgCam.aspect = camera.aspect; bgCam.updateProjectionMatrix();
        yawQ.setFromAxisAngle(UP, anchorYaw); rel.copy(camera.position).applyQuaternion(yawQ);
        bgCam.position.copy(rel).add(anchor); bgCam.quaternion.copy(yawQ).multiply(camera.quaternion);
        renderer.autoClear = true; renderer.render(backdrop.scene, bgCam);
        renderer.autoClear = false; renderer.clearDepth();
        renderer.render(stage.scene, camera);
        renderer.autoClear = true;
      } else renderer.render(stage.scene, camera);
      if (current && !firstFrame) { firstFrame = true; requestAnimationFrame(() => readyRef.current?.()); }
      frames++; fpsT += dt;
      if (fpsT >= 0.5) { fpsRef.current?.(Math.round(frames / fpsT)); frames = 0; fpsT = 0; }
    };
    raf = requestAnimationFrame(loop);
    const onVis = () => { last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      token++;
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      window.removeEventListener("pointermove", onCursor); moteGeo.dispose(); moteMat.dispose(); moteTex.dispose();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointermove", move);
      renderer.domElement.removeEventListener("pointerup", up);
      renderer.domElement.removeEventListener("pointercancel", up);
      current?.inst.dispose();
      members.forEach((m) => m?.inst.dispose());
      stage.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => { api.current?.setHero(heroId); }, [heroId]);
  useEffect(() => { if (modo) api.current?.setModo(modo); }, [modo]);
  useEffect(() => { api.current?.setPerfil(perfil); }, [perfil]);
  useEffect(() => { api.current?.setTitulo(titulo); }, [titulo]);
  const squadKey = squad ? squad.map((s) => `${s.key}:${s.hero}:${s.team}`).join("|") : "";
  useEffect(() => { api.current?.setSquad(squad ?? null); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squadKey]);

  return (
    <div className="ar-stage" ref={host} role="img" aria-label={`${HEROES[heroId].nome} em pose de apresentação. Arraste para girar.`}>
      {squad && squad.slice(0, 4).map((s, i) => (
        <div key={i} className="ar-slot-tag" data-i={i} ref={(el) => { tagRefs.current[i] = el; }} data-team={s.team} data-empty={s.hero ? "0" : "1"}>
          {s.hero ? (
            <>
              {s.host && <Coroa className="ar-crown-float" />}
              <span className="ar-tag-row">
                <button type="button" className={`ar-tag-name${s.you ? " ar-tag-you" : ""}`} data-click="1" aria-label={`${s.nome}: abrir opções`} onClick={() => perfilRef.current?.(s)}>{s.host && <Coroa className="ar-crown-sm" />}<span className="ar-tag-ico"><HeroPhoto hero={s.hero} /></span><b>{s.nome}</b></button>
              </span>
              <span className="ar-badges">
                {s.host && <em data-b="lider">LÍDER</em>}
                {s.bot ? <em data-b="bot">BOT</em> : !s.offline && <em data-b={s.ready ? "pronto" : "espera"}>{s.ready ? "PRONTO" : "AGUARDANDO"}</em>}
              </span>
            </>
          ) : (
            <button type="button" className="ar-plus" aria-label="Convidar para esta vaga" onClick={() => slotRef.current?.(i)}>+</button>
          )}
        </div>
      ))}
    </div>
  );
}

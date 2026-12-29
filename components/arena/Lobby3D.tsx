"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { HeroId } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { HeroPhoto } from "./HeroPhoto";
import { instantiateHero, type HeroInstance } from "@/lib/arena/render/AssetPipeline";
import { lobbyPose, placeProps } from "@/lib/arena/render/lobbyPoses";
import { HeroPoser } from "@/lib/arena/render/Rig";
import { buildStage } from "@/lib/arena/render/StageScene";
import { getDirector } from "@/lib/arena/director";

/** Uma vaga do palco do esquadrão (4 pedestais). hero = null → vaga livre com botão "+". */
export interface SlotView { key: string; hero: HeroId | null; team: "a" | "b" | "ffa" | "coop"; nome: string; host: boolean; ready: boolean; you: boolean; bot: boolean }
interface Props { perfil?: boolean; heroId: HeroId; squad?: SlotView[] | null; onSlot?: (i: number) => void; onReady?: () => void; onFps?: (fps: number) => void }
interface Squad { key: string; hero: HeroId; inst: HeroInstance; poser: HeroPoser }
const SLOT_X = [-2.5, -0.83, 0.83, 2.5];
const TEAM_COLOR: Record<SlotView["team"], number> = { a: 0x2f7bff, b: 0xff4057, ffa: 0x2fe6ff, coop: 0x2fe6ff };
interface Current { id: HeroId; inst: HeroInstance; poser: HeroPoser }

const FOV = 30;

/** Palco cinematográfico em tela cheia: cenário real, herói grande visto de baixo, nome gigante atrás dele. */
export function Lobby3D({ perfil = false, heroId, squad, onSlot, onReady, onFps }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setHero: (id: HeroId) => void; setSquad: (s: SlotView[] | null) => void; setPerfil: (on: boolean) => void } | null>(null);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);
  const squadRef = useRef<SlotView[] | null>(squad ?? null);
  const slotRef = useRef(onSlot);
  useEffect(() => { squadRef.current = squad ?? null; slotRef.current = onSlot; });
  const readyRef = useRef(onReady);
  const fpsRef = useRef(onFps);
  useEffect(() => { readyRef.current = onReady; fpsRef.current = onFps; });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "ar-canvas";
    el.appendChild(renderer.domElement);

    const stage = buildStage(renderer);
    const heroGroup = new THREE.Group();
    stage.scene.add(heroGroup);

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
    const down = (e: PointerEvent) => { drag = true; lastX = e.clientX; yawVel = 0; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!drag) return; const d = e.clientX - lastX; lastX = e.clientX; yawOff += d * 0.011; yawVel = d * 0.011; idle = 0; };
    const up = () => { drag = false; };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointermove", move);
    renderer.domElement.addEventListener("pointerup", up);
    renderer.domElement.addEventListener("pointercancel", up);

    let current: Current | null = null;
    let token = 0, pop = 1, firstFrame = false, slide = 1;

    // ---- palco do esquadrão: 4 pedestais luminosos, heróis lado a lado ----
    const squadGroup = new THREE.Group(); squadGroup.visible = false; stage.scene.add(squadGroup);
    const ped = SLOT_X.map((x) => {
      const g = new THREE.Group(); g.position.set(x, 0, 0);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.5, metalness: 0.4 }));
      base.position.y = 0.06;
      const ringM = new THREE.MeshBasicMaterial({ color: 0x2fe6ff, toneMapped: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.76, 64), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.13;
      const glowM = new THREE.MeshBasicMaterial({ color: 0x2fe6ff, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false });
      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), glowM); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.125;
      g.add(base, ring, glow); squadGroup.add(g);
      return { g, ringM, glowM, base, ring, glow };
    });
    const members: (Squad | null)[] = [null, null, null, null];
    const tokens = [0, 0, 0, 0];
    let squadOn = false;
    const setSquad = (slots: SlotView[] | null) => {
      squadOn = !!slots;
      squadGroup.visible = squadOn; heroGroup.visible = !squadOn; stage.title.visible = !squadOn;
      if (!slots) { members.forEach((m, i) => { if (m) { squadGroup.remove(m.inst.pivot); m.inst.dispose(); members[i] = null; } }); return; }
      slots.slice(0, 4).forEach((s, i) => {
        const col = TEAM_COLOR[s.team];
        ped[i].ringM.color.setHex(col); ped[i].glowM.color.setHex(col);
        const cur = members[i];
        if (!s.hero) { if (cur) { squadGroup.remove(cur.inst.pivot); cur.inst.dispose(); members[i] = null; } tokens[i]++; return; }
        if (cur && cur.key === s.key && cur.hero === s.hero) return;
        const my = ++tokens[i];
        void instantiateHero(s.hero, renderer.capabilities.getMaxAnisotropy()).then((inst) => {
          if (my !== tokens[i]) { inst.dispose(); return; }
          const old = members[i]; if (old) { squadGroup.remove(old.inst.pivot); old.inst.dispose(); }
          inst.pivot.position.set(SLOT_X[i], 0.12, 0); inst.pivot.scale.setScalar(0.01);
          squadGroup.add(inst.pivot);
          members[i] = { key: s.key, hero: s.hero as HeroId, inst, poser: new HeroPoser(inst) };
        });
      });
    };
    const proj = new THREE.Vector3();
    const place = (i: number, y: number) => {
      const el = tagRefs.current[i]; if (!el) return;
      proj.set(SLOT_X[i], y, 0).project(camera);
      const vis = proj.z < 1;
      el.style.transform = `translate(${(proj.x * 0.5 + 0.5) * (host.current?.clientWidth ?? 1)}px, ${(-proj.y * 0.5 + 0.5) * (host.current?.clientHeight ?? 1)}px) translate(-50%, -100%)`;
      el.style.visibility = squadOn && vis ? "visible" : "hidden";
    };

    const setHero = (id: HeroId) => {
      const my = ++token;
      accentTo.set(HEROES[id].cor);
      stage.setTitle(HEROES[id].nome);
      instantiateHero(id, renderer.capabilities.getMaxAnisotropy()).then((inst) => {
        if (my !== token) { inst.dispose(); return; }
        if (current) { heroGroup.remove(current.inst.pivot); current.inst.dispose(); }
        heroGroup.add(inst.pivot);
        current = { id, inst, poser: new HeroPoser(inst) };
        pop = 0; slide = 0; yawOff = 0; yawVel = 0;
      });
    };
    // Perfil do herói: some o cenário e deixa o herói sobre o fundo colorido da tela (canvas transparente).
    const bg0 = stage.scene.background, fog0 = stage.scene.fog;
    const setPerfil = (on: boolean) => {
      stage.scene.background = on ? null : bg0;
      stage.scene.fog = on ? null : fog0;
      for (const c of stage.scene.children) {
        if (c === heroGroup || (c as THREE.Light).isLight) continue;
        c.visible = !on;
      }
    };
    api.current = { setHero, setSquad, setPerfil };

    let raf = 0, last = performance.now(), t = 0, frames = 0, fpsT = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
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
        const d = Math.max(12.5 / (2 * tt * camera.aspect), 6.5);
        camera.position.set(0.75, 1.45, d); camera.lookAt(0.75, 1.05, 0); // desloca para o miolo livre entre os painéis
        ped.forEach((p, i) => { p.glowM.opacity = 0.2 + 0.08 * Math.sin(t * 2 + i); });
        members.forEach((m, i) => {
          if (!m) return;
          const sc = Math.min(1, m.inst.pivot.scale.x + dt * 2.4); m.inst.pivot.scale.setScalar(Math.max(0.01, sc * 0.9));
          m.inst.pivot.rotation.y = -SLOT_X[i] * 0.07 + Math.sin(t * 0.6 + i) * 0.05;
          m.poser.pose(lobbyPose(m.hero), dt, Math.sin(t * 1.7 + i));
          placeProps(m.inst);
        });
        // modo Diretor: a câmera do lobby segue a tomada scriptada (window.__director)
        const dir = getDirector();
        const cf = dir?.active ? dir.frame(dt, () => null) : null;
        if (cf) {
          camera.position.set(cf.pos.x, cf.pos.y, cf.pos.z); camera.lookAt(cf.look.x, cf.look.y, cf.look.z);
          if (Math.abs(camera.fov - cf.fov) > 0.001) { camera.fov = cf.fov; camera.updateProjectionMatrix(); }
          camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); // as plaquetas projetam com a câmera deste quadro
        }
        for (let i = 0; i < 4; i++) place(i, squadRef.current?.[i]?.hero ? 2.45 : 1.0);
      } else {
        camera.position.x = (1 - es) * 0.9;
        camera.lookAt(0, camera.aspect < 1 ? 0.45 : 1.0, 0);
      }

      if (current && !squadOn) {
        pop = Math.min(1, pop + dt * 2.2);
        const e = 1 - Math.pow(1 - pop, 3);
        const { inst, poser, id } = current;
        if (!drag) { idle += dt; yawOff += yawVel; yawVel *= 0.92; if (idle > 2.5) yawOff *= 1 - Math.min(1, dt * 1.2); }
        inst.pivot.rotation.y = 0.3 + Math.sin(t * 0.5) * 0.1 + yawOff;
        inst.pivot.scale.setScalar(0.92 + 0.08 * e);
        poser.pose(lobbyPose(id), dt, Math.sin(t * 1.7));
        placeProps(inst);
      }
      renderer.render(stage.scene, camera);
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
  useEffect(() => { api.current?.setPerfil(perfil); }, [perfil]);
  const squadKey = squad ? squad.map((s) => `${s.key}:${s.hero}:${s.team}`).join("|") : "";
  useEffect(() => { api.current?.setSquad(squad ?? null); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [squadKey]);

  return (
    <div className="ar-stage" ref={host} role="img" aria-label={`${HEROES[heroId].nome} em pose de apresentação. Arraste para girar.`}>
      {squad && squad.slice(0, 4).map((s, i) => (
        <div key={i} className="ar-slot-tag" ref={(el) => { tagRefs.current[i] = el; }} data-team={s.team} data-empty={s.hero ? "0" : "1"}>
          {s.hero ? (
            <>
              <span className="ar-tag-name">{s.host && <i className="ar-crown" aria-label="Host">♛</i>}<span className="ar-tag-ico"><HeroPhoto hero={s.hero} /></span><b>{s.nome}</b></span>
              <span className="ar-tag-state" data-ready={s.ready ? "1" : "0"}>{s.ready ? "PRONTO" : "AGUARDANDO..."}</span>
            </>
          ) : (
            <button type="button" className="ar-plus" aria-label="Convidar para esta vaga" onClick={() => slotRef.current?.(i)}>+</button>
          )}
        </div>
      ))}
    </div>
  );
}

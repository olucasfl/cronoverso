"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { HeroId } from "@/lib/arena/core/types";
import { HEROES } from "@/lib/arena/heroes";
import { instantiateHero, type HeroInstance } from "@/lib/arena/render/AssetPipeline";
import { lobbyPose, placeProps } from "@/lib/arena/render/lobbyPoses";
import { HeroPoser } from "@/lib/arena/render/Rig";
import { buildStage } from "@/lib/arena/render/StageScene";

interface Props { heroId: HeroId; onReady?: () => void; onFps?: (fps: number) => void }
interface Current { id: HeroId; inst: HeroInstance; poser: HeroPoser }

const FOV = 30;

/** Palco cinematográfico em tela cheia: cenário real, herói grande visto de baixo, nome gigante atrás dele. */
export function Lobby3D({ heroId, onReady, onFps }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setHero: (id: HeroId) => void } | null>(null);
  const readyRef = useRef(onReady);
  const fpsRef = useRef(onFps);
  useEffect(() => { readyRef.current = onReady; fpsRef.current = onFps; });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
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
    api.current = { setHero };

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
      camera.position.x = (1 - es) * 0.9;
      camera.lookAt(0, camera.aspect < 1 ? 0.45 : 1.0, 0);

      if (current) {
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
      stage.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => { api.current?.setHero(heroId); }, [heroId]);

  return <div className="ar-stage" ref={host} role="img" aria-label={`${HEROES[heroId].nome} em pose de apresentação. Arraste para girar.`} />;
}

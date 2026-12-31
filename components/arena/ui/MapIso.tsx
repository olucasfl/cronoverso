"use client";
import { useEffect, useRef } from "react";
import { DEFAULT_MAP, layoutFor, PORTAL_INFO } from "@/lib/arena/core/maps";
import type { GameModeId } from "@/lib/arena/core/types";

type P2 = { x: number; y: number };
interface Prim { depth: number; draw(c: CanvasRenderingContext2D): void }

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
};

/** Mapa do modo em perspectiva isométrica, desenhado a partir dos dados reais da arena (pilares, plataformas, bases, zona), girando devagar. */
export function MapIso({ mode, accent, className }: { mode: GameModeId; accent: string; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = cv.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const map = layoutFor(mode, DEFAULT_MAP[mode]);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, yaw = -0.6, W = 0, H = 0, last = performance.now();
    const fit = () => { const r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); W = Math.max(2, r.width); H = Math.max(2, r.height); canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(canvas);

    const draw = () => {
      const k = Math.min(W / (map.radius * 2.25), H / (map.radius * 1.35)), cx = W / 2, cy = H * 0.58, Y = k * 1.1, T = 0.5;
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const rot = (x: number, z: number) => ({ x: x * cs - z * sn, z: x * sn + z * cs });
      const proj = (x: number, z: number, y = 0): P2 & { z: number } => { const r = rot(x, z); return { x: cx + r.x * k, y: cy + r.z * k * T - y * Y, z: r.z }; };
      ctx.clearRect(0, 0, W, H);
      // chão: disco da arena com brilho do modo
      ctx.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, p = proj(Math.cos(a) * map.radius, Math.sin(a) * map.radius); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, map.radius * k);
      g.addColorStop(0, shade("#2b3a55", 1.15)); g.addColorStop(1, "#141c2d"); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = accent; ctx.globalAlpha = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
      // zona de Dominação e bases
      const ring = (x: number, z: number, r: number, color: string, w = 2) => { ctx.beginPath(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, p = proj(x + Math.cos(a) * r, z + Math.sin(a) * r); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); } ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(); };
      if (mode === "dominacao") { ring(map.point.x, map.point.z, map.point.r, "#f5b041", 3); ctx.globalAlpha = 0.16; ctx.fillStyle = "#f5b041"; ctx.fill(); ctx.globalAlpha = 1; }
      for (const s of map.spawnsA.slice(0, 4)) ring(s.x, s.z, 1.6, "#00d2ff", 2.5);
      if (mode !== "caos" && mode !== "horda") for (const s of map.spawnsB.slice(0, 4)) ring(s.x, s.z, 1.6, "#ff4655", 2.5);
      if (mode === "caos") for (const s of map.ffa.slice(0, 4)) ring(s.x, s.z, 1.6, "#ff7a2a", 2.5);

      const prims: Prim[] = [];
      const prism = (pts: { x: number; z: number }[], y0: number, top: number, color: string) => {
        const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, z: a.z + p.z / pts.length }), { x: 0, z: 0 });
        prims.push({ depth: proj(c.x, c.z).z, draw: (q) => {
          const n = pts.length;
          for (let i = 0; i < n; i++) {
            const a = pts[i], b = pts[(i + 1) % n];
            const mx = (a.x + b.x) / 2 - c.x, mz = (a.z + b.z) / 2 - c.z;
            const nr = rot(mx, mz); if (nr.z <= 0) continue; // só as faces voltadas para quem olha
            const p1 = proj(a.x, a.z, y0), p2 = proj(b.x, b.z, y0), p3 = proj(b.x, b.z, top), p4 = proj(a.x, a.z, top);
            q.beginPath(); q.moveTo(p1.x, p1.y); q.lineTo(p2.x, p2.y); q.lineTo(p3.x, p3.y); q.lineTo(p4.x, p4.y); q.closePath();
            q.fillStyle = shade(color, 0.55 + 0.25 * (nr.x > 0 ? 1 : 0)); q.fill();
          }
          q.beginPath(); pts.forEach((p, i) => { const t = proj(p.x, p.z, top); if (i) q.lineTo(t.x, t.y); else q.moveTo(t.x, t.y); }); q.closePath();
          q.fillStyle = shade(color, 1.05); q.fill(); q.strokeStyle = "rgba(255,255,255,0.18)"; q.lineWidth = 1; q.stroke();
        } });
      };
      for (const b of map.terrain.boxes) prism([{ x: b.x - b.hx, z: b.z - b.hz }, { x: b.x + b.hx, z: b.z - b.hz }, { x: b.x + b.hx, z: b.z + b.hz }, { x: b.x - b.hx, z: b.z + b.hz }], b.y0, b.top, b.top > 4 ? "#7b8fb5" : b.top > 1.5 ? "#6a7da0" : "#586a8c");
      for (const r of map.terrain.ramps) prism([{ x: r.x - r.hx, z: r.z - r.hz }, { x: r.x + r.hx, z: r.z - r.hz }, { x: r.x + r.hx, z: r.z + r.hz }, { x: r.x - r.hx, z: r.z + r.hz }], 0, r.top * 0.55, "#8aa0c8");
      for (const o of map.obstacles) { const pts = Array.from({ length: 12 }, (_, i) => ({ x: o.x + Math.cos((i / 12) * Math.PI * 2) * o.r, z: o.z + Math.sin((i / 12) * Math.PI * 2) * o.r })); prism(pts, 0, o.h ?? 3, "#c9a45a"); }
      prims.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw(ctx));
      // marcadores por cima: pedestais e portões
      for (const p of map.pedestals) { const s = proj(p.x, p.z, p.y); ctx.beginPath(); ctx.arc(s.x, s.y, 3.2, 0, 7); ctx.fillStyle = p.kind === "health" ? "#6dff9a" : p.kind === "ult" ? "#f5b041" : "#b36bff"; ctx.fill(); }
      if (mode === "horda") for (const p of map.portals) { const s = proj(p.x, p.z, 0.5), col = PORTAL_INFO[p.label]?.cor ?? "#b36bff"; ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.fillStyle = "#0b0f18"; ctx.font = "800 9px sans-serif"; ctx.textAlign = "center"; ctx.fillText(p.label, s.x, s.y + 3); }
    };
    const loop = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; yaw += dt * 0.18; draw(); raf = requestAnimationFrame(loop); };
    if (reduce) draw(); else raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [mode, accent]);
  return <canvas ref={cv} className={className} role="img" aria-label="Mapa do modo em perspectiva" />;
}

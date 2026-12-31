"use client";
import { useEffect, useRef } from "react";
import type { MiniData } from "@/lib/arena/core/minimap";

const SIZE = 144;
const PED_COLOR: Record<string, string> = { health: "#3dff8a", ult: "#ffc21a", cdr: "#33d6ff", haste: "#ff7a2f", supreme: "#d48cff", supply: "#3de0c4" };

/** Minimapa tático: planta do mapa, pedestais, aliados e inimigos próximos. Canvas 2D a 15 Hz, fora do loop de 60 Hz. */
export function Minimap({ source }: { source: { current: (() => MiniData) | null } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = SIZE * dpr; cv.height = SIZE * dpr;
    const g = cv.getContext("2d"); if (!g) return;
    g.scale(dpr, dpr);
    let n = 0, layer: HTMLCanvasElement | null = null, layerKey: unknown = null, layerRadius = 0;
    const draw = () => {
      const d = source.current?.(); if (!d) return;
      n++;
      const k = (SIZE / 2 - 6) / d.radius, c = SIZE / 2;
      const X = (x: number) => c + x * k, Z = (z: number) => c + z * k;
      g.clearRect(0, 0, SIZE, SIZE);
      // a planta (disco, terreno, rampas, pilares, jump-pads) não muda durante a partida: desenhada uma vez numa camada e só copiada a 15 Hz
      // (a Cidade Fruzer tem milhares de caixas; refazer todas a cada quadro custaria mais que o resto do HUD junto)
      if (!layer || layerKey !== d.terrain || layerRadius !== d.radius) {
        layer ??= document.createElement("canvas");
        layer.width = SIZE * dpr; layer.height = SIZE * dpr;
        const l = layer.getContext("2d"); if (!l) return;
        l.scale(dpr, dpr);
        l.fillStyle = "rgba(14,22,40,0.92)"; l.beginPath(); l.arc(c, c, d.radius * k, 0, Math.PI * 2); l.fill();
        l.save(); l.beginPath(); l.arc(c, c, d.radius * k, 0, Math.PI * 2); l.clip();
        // terreno: lajes mais claras, muretas escuras, rampas em degradê
        for (const b of d.terrain.boxes) {
          l.fillStyle = b.y0 > 0 ? "rgba(130,170,255,0.30)" : "rgba(170,190,230,0.55)";
          l.fillRect(X(b.x - b.hx), Z(b.z - b.hz), b.hx * 2 * k, b.hz * 2 * k);
          if (b.y0 > 0) { l.strokeStyle = "rgba(140,190,255,0.8)"; l.lineWidth = 1; l.strokeRect(X(b.x - b.hx), Z(b.z - b.hz), b.hx * 2 * k, b.hz * 2 * k); }
        }
        for (const r of d.terrain.ramps) {
          const x0 = X(r.x - r.hx), z0 = Z(r.z - r.hz), w = r.hx * 2 * k, h = r.hz * 2 * k;
          const gr = r.axis === "z" ? l.createLinearGradient(0, r.dir === 1 ? z0 : z0 + h, 0, r.dir === 1 ? z0 + h : z0) : l.createLinearGradient(r.dir === 1 ? x0 : x0 + w, 0, r.dir === 1 ? x0 + w : x0, 0);
          gr.addColorStop(0, "rgba(120,160,255,0.1)"); gr.addColorStop(1, "rgba(180,210,255,0.8)");
          l.fillStyle = gr; l.fillRect(x0, z0, w, h);
        }
        l.fillStyle = "rgba(210,225,255,0.85)";
        for (const p of d.pillars) { l.beginPath(); l.arc(X(p.x), Z(p.z), Math.max(1.6, p.r * k), 0, Math.PI * 2); l.fill(); }
        l.fillStyle = "#33e6ff";
        for (const p of d.terrain.pads) { l.beginPath(); l.arc(X(p.x), Z(p.z), Math.max(2, p.r * k), 0, Math.PI * 2); l.fill(); }
        l.restore();
        layerKey = d.terrain; layerRadius = d.radius;
      }
      g.drawImage(layer, 0, 0, SIZE, SIZE);
      g.strokeStyle = "rgba(120,170,255,0.55)"; g.lineWidth = 1.5; g.beginPath(); g.arc(c, c, d.radius * k, 0, Math.PI * 2); g.stroke();
      if (d.point) { g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 1.2; g.beginPath(); g.arc(X(d.point.x), Z(d.point.z), d.point.r * k, 0, Math.PI * 2); g.stroke(); }
      if (d.zone !== null) { g.strokeStyle = "rgba(255,64,87,0.9)"; g.lineWidth = 1.5; g.beginPath(); g.arc(c, c, d.zone * k, 0, Math.PI * 2); g.stroke(); }
      // portais da Horda: o que está liberando a onda pisca em vermelho
      g.font = "700 9px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      for (const p of d.portals) {
        const blink = p.active ? 0.6 + 0.4 * Math.sin(n * 0.9) : 0.35;
        g.fillStyle = p.active ? `rgba(255,58,92,${blink})` : "rgba(140,90,255,0.55)";
        g.beginPath(); g.arc(X(p.x), Z(p.z), 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#fff"; g.fillText(p.label, X(p.x), Z(p.z) + 0.5);
      }
      // estações do treino: círculo na cor da zona com a inicial
      if (d.zonas) for (const z of d.zonas) {
        g.strokeStyle = z.cor; g.globalAlpha = 0.85; g.lineWidth = 1.4; g.beginPath(); g.arc(X(z.x), Z(z.z), Math.max(5, z.r * k), 0, Math.PI * 2); g.stroke();
        g.globalAlpha = 0.18; g.fillStyle = z.cor; g.fill(); g.globalAlpha = 1; g.fillStyle = z.cor; g.fillText(z.letra, X(z.x), Z(z.z) + 0.5);
      }
      // pedestais: pronto = cheio; recarregando = anel enchendo; apagado = pontinho cinza
      for (const p of d.peds) {
        const col = PED_COLOR[p.kind] ?? "#fff", x = X(p.x), z = Z(p.z), rr = p.kind === "supreme" ? 5 : 4;
        if (p.state === "off") { g.fillStyle = "rgba(150,160,180,0.45)"; g.beginPath(); g.arc(x, z, 2, 0, Math.PI * 2); g.fill(); continue; }
        if (p.state === "ready") { g.fillStyle = col; g.beginPath(); g.arc(x, z, rr, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#0b1020"; g.lineWidth = 1; g.stroke(); }
        else {
          g.strokeStyle = "rgba(255,255,255,0.2)"; g.lineWidth = 2; g.beginPath(); g.arc(x, z, rr, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = col; g.beginPath(); g.arc(x, z, rr, -Math.PI / 2, -Math.PI / 2 + p.pct * Math.PI * 2); g.stroke();
        }
        if (p.warn && Math.floor(n / 4) % 2 === 0) { g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, z, rr + 3.5, 0, Math.PI * 2); g.stroke(); }
      }
      // aliados (azul), inimigos próximos (vermelho), chefes maiores
      g.fillStyle = "#2fc4ff"; for (const a of d.allies) { g.beginPath(); g.arc(X(a.x), Z(a.z), 3, 0, Math.PI * 2); g.fill(); }
      for (const f of d.foes) { g.fillStyle = "#ff4057"; g.beginPath(); g.arc(X(f.x), Z(f.z), f.boss ? 5 : 3, 0, Math.PI * 2); g.fill(); if (f.boss) { g.strokeStyle = "#fff"; g.lineWidth = 1; g.stroke(); } }
      // você: seta branca apontando para onde olha
      if (d.me.alive) {
        const px = X(d.me.x), pz = Z(d.me.z), a = Math.atan2(d.me.dz, d.me.dx);
        g.save(); g.translate(px, pz); g.rotate(a);
        g.fillStyle = "#fff"; g.strokeStyle = "#0b1020"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, 4); g.lineTo(-2, 0); g.lineTo(-4, -4); g.closePath(); g.fill(); g.stroke(); g.restore();
      }
    };
    draw();
    const id = window.setInterval(draw, 1000 / 15);
    return () => window.clearInterval(id);
  }, [source]);
  return <div className="ar-mini" aria-hidden="true"><canvas ref={ref} style={{ width: SIZE, height: SIZE }} /></div>;
}

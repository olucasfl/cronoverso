"use client";
import { useEffect, useRef, useState } from "react";
import { enquadramento, quadroEm, resumoDaMorte, type Repeticao as Rep } from "@/lib/arena/replay";
import type { MiniData } from "@/lib/arena/core/minimap";

const SIZE = 232;

/**
 * "Como você morreu": repetição dos últimos segundos vista de cima, em laço, enquanto o jogador espera para voltar.
 * Mostra de onde veio cada golpe; não é uma câmera 3D. Canvas 2D só enquanto está na tela.
 */
export function RepeticaoMorte({ rep, mapa, onFechar }: { rep: Rep; mapa: Pick<MiniData, "radius" | "terrain" | "point"> | null; onFechar: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [lenta, setLenta] = useState(false);
  const lentaRef = useRef(false);
  useEffect(() => { lentaRef.current = lenta; }, [lenta]);
  const resumo = resumoDaMorte(rep);

  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const reduz = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = SIZE * dpr; cv.height = SIZE * dpr;
    const g = cv.getContext("2d"); if (!g) return;
    g.scale(dpr, dpr);
    const cam = enquadramento(rep);
    const k = (SIZE / 2 - 8) / cam.metade, c = SIZE / 2;
    const X = (x: number) => c + (x - cam.cx) * k, Z = (z: number) => c + (z - cam.cz) * k;
    const duracao = Math.max(0.5, rep.ate - rep.de);
    let t = 0, last = performance.now(), raf = 0, pausaFim = 0;
    const cor = (id: string, team: string) => (id === rep.meuId ? "#33d6ff" : team === rep.quadros[0]?.corpos.find((q) => q.id === rep.meuId)?.team && team !== "solo" ? "#3dff8a" : "#ff4057");
    const draw = (agora: number) => {
      const dt = Math.min(0.05, (agora - last) / 1000); last = agora;
      if (reduz) t = duracao; // sem movimento decorativo: mostra o instante final parado
      else if (pausaFim > 0) { pausaFim -= dt; if (pausaFim <= 0) t = 0; }
      else { t += dt * (lentaRef.current ? 0.35 : 1); if (t >= duracao) { t = duracao; pausaFim = 1.1; } }
      const tempo = rep.de + t;
      const q = quadroEm(rep, tempo);
      g.clearRect(0, 0, SIZE, SIZE);
      g.fillStyle = "rgba(10,16,30,0.94)"; g.fillRect(0, 0, SIZE, SIZE);
      if (mapa) {
        g.strokeStyle = "rgba(120,170,255,0.35)"; g.lineWidth = 1; g.beginPath(); g.arc(X(0), Z(0), mapa.radius * k, 0, Math.PI * 2); g.stroke();
        for (const b of mapa.terrain.boxes) {
          g.fillStyle = b.y0 > 0 ? "rgba(130,170,255,0.22)" : "rgba(170,190,230,0.42)";
          g.fillRect(X(b.x - b.hx), Z(b.z - b.hz), b.hx * 2 * k, b.hz * 2 * k);
        }
      }
      // rastro de 1 s de cada um
      for (const f of rep.quadros) {
        if (f.t > tempo || f.t < tempo - 1) continue;
        const a = 1 - (tempo - f.t);
        for (const co of f.corpos) { if (!co.alive) continue; g.fillStyle = cor(co.id, co.team); g.globalAlpha = 0.22 * a; g.beginPath(); g.arc(X(co.x), Z(co.z), 2.2, 0, Math.PI * 2); g.fill(); }
      }
      g.globalAlpha = 1;
      const eu = q.corpos.find((o) => o.id === rep.meuId);
      // golpes recebidos nos últimos 0,5 s: linha do atacante até mim
      for (const gp of rep.golpes) {
        const idade = tempo - gp.t; if (idade < 0 || idade > 0.5 || !gp.de || !eu) continue;
        const at = q.corpos.find((o) => o.id === gp.de); if (!at) continue;
        g.strokeStyle = "#ffc21a"; g.globalAlpha = 1 - idade / 0.5; g.lineWidth = 2;
        g.beginPath(); g.moveTo(X(at.x), Z(at.z)); g.lineTo(X(eu.x), Z(eu.z)); g.stroke(); g.globalAlpha = 1;
      }
      for (const co of q.corpos) {
        const vivo = co.alive && co.hp > 0;
        const raio = co.id === rep.meuId ? 6.5 : 5.5;
        if (!vivo) { g.strokeStyle = co.id === rep.meuId ? "#33d6ff" : "#ff4057"; g.lineWidth = 2; g.beginPath(); g.moveTo(X(co.x) - 4, Z(co.z) - 4); g.lineTo(X(co.x) + 4, Z(co.z) + 4); g.moveTo(X(co.x) + 4, Z(co.z) - 4); g.lineTo(X(co.x) - 4, Z(co.z) + 4); g.stroke(); continue; }
        g.fillStyle = cor(co.id, co.team); g.beginPath(); g.arc(X(co.x), Z(co.z), raio, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 2; g.beginPath(); g.arc(X(co.x), Z(co.z), raio + 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, co.hp / co.maxHp))); g.stroke();
      }
      // relógio relativo à morte: -N,N s
      g.fillStyle = "rgba(255,255,255,0.9)"; g.font = "700 12px sans-serif"; g.textAlign = "right";
      g.fillText(`-${Math.max(0, rep.ate - tempo).toFixed(1).replace(".", ",")} s`, SIZE - 8, 16);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [rep, mapa]);

  return (
    <aside className="ar-replay" aria-label="Como você morreu">
      <header><b>Como você morreu</b><button type="button" onClick={onFechar} aria-label="Fechar repetição">Fechar</button></header>
      <canvas ref={ref} style={{ width: SIZE, height: SIZE }} role="img" aria-label="Vista de cima dos últimos segundos antes da sua eliminação" />
      <p>{resumo.texto}</p>
      <footer>
        <span><i data-k="eu" />Você</span><span><i data-k="ally" />Aliado</span><span><i data-k="foe" />Inimigo</span>
        <button type="button" className="ar-replay-slow" aria-pressed={lenta} onClick={() => setLenta((x) => !x)}>Câmera lenta</button>
      </footer>
    </aside>
  );
}

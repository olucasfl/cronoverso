"use client";

import { useEffect, useRef } from "react";
import type { Poder } from "@/lib/cronoverso";

const EVENTO = "cronoverso:poder";

/** Dispara um efeito na tela, no ponto do clique. */
export function usarPoder(poder: Poder, x: number, y: number) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { poder, x, y } }));
}

const CORES: Record<Poder, string> = {
  repulsor: "#7fe7ff", raio: "#a9c8ff", teia: "#f4f1ea", magia: "#ffb020", caos: "#ff2b55",
  escudo: "#4aa3ff", po: "#c9a27a", foton: "#ffd84d", impacto: "#ff6b2c",
};

type Efeito = { poder: Poder; x: number; y: number; inicio: number; semente: number[] };

function desenhar(c: CanvasRenderingContext2D, e: Efeito, t: number) {
  const { x, y, poder, semente } = e;
  const cor = CORES[poder];
  const solta = 1 - (1 - t) ** 3; // desacelera no fim
  c.globalAlpha = 1 - t;
  c.strokeStyle = c.fillStyle = cor;
  c.shadowColor = cor;
  c.shadowBlur = 18;
  c.lineWidth = 2.5;
  const anel = (r: number) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); };

  if (poder === "raio") {
    for (let i = 0; i < 6; i++) {
      const ang = semente[i] * Math.PI * 2;
      c.beginPath();
      c.moveTo(x, y);
      for (let p = 1; p <= 6; p++) {
        const d = p * 30 * solta;
        const desvio = (semente[(i * 6 + p) % semente.length] - 0.5) * 40;
        c.lineTo(x + Math.cos(ang) * d - Math.sin(ang) * desvio, y + Math.sin(ang) * d + Math.cos(ang) * desvio);
      }
      c.stroke();
    }
  } else if (poder === "teia") {
    const raio = 150 * solta;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * raio, y + Math.sin(a) * raio); c.stroke();
    }
    for (let v = 1; v <= 4; v++) {
      c.beginPath();
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 2, r = (raio * v) / 4.3;
        c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.stroke();
    }
  } else if (poder === "magia") {
    c.setLineDash([10, 7]);
    c.lineDashOffset = t * 90;
    [40, 75, 100].forEach((r) => anel(r * solta));
    c.setLineDash([]);
    for (let q = 0; q < 2; q++) {
      const lado = 110 * solta, giro = t * 3 + q * (Math.PI / 4);
      c.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = giro + (i * Math.PI) / 2;
        c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * lado * 0.7, y + Math.sin(a) * lado * 0.7);
      }
      c.stroke();
    }
  } else if (poder === "escudo" || poder === "repulsor") {
    [1, 0.68, 0.38].forEach((f) => anel(130 * solta * f));
    if (poder === "repulsor") { c.beginPath(); c.arc(x, y, 34 * (1 - t), 0, Math.PI * 2); c.fill(); }
  } else {
    // Partículas: pó, caos, fóton e impacto mudam o movimento.
    for (let i = 0; i < 60; i++) {
      const a = semente[i] * Math.PI * 2 + (poder === "caos" ? t * 4 : 0);
      const d = (30 + semente[(i + 17) % 60] * 140) * solta;
      const cai = poder === "po" ? -t * 70 * semente[(i + 5) % 60] : 0;
      const tam = 1 + semente[(i + 31) % 60] * 4;
      if (poder === "foton") {
        c.beginPath(); c.moveTo(x + Math.cos(a) * d * 0.5, y + Math.sin(a) * d * 0.5);
        c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); c.stroke();
      } else {
        c.fillRect(x + Math.cos(a) * d + (poder === "po" ? t * 60 : 0), y + Math.sin(a) * d + cai, tam, tam);
      }
    }
  }
}

export function Poderes() {
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = tela.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    let efeitos: Efeito[] = [];
    let quadro = 0;

    const passo = (agora: number) => {
      c.clearRect(0, 0, innerWidth, innerHeight);
      efeitos = efeitos.filter((e) => agora - e.inicio < 800);
      efeitos.forEach((e) => { c.save(); desenhar(c, e, Math.max(0, agora - e.inicio) / 800); c.restore(); });
      quadro = efeitos.length ? requestAnimationFrame(passo) : 0;
    };

    const novo = (ev: Event) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const escala = Math.min(devicePixelRatio, 2);
      canvas.width = innerWidth * escala;
      canvas.height = innerHeight * escala;
      c.setTransform(escala, 0, 0, escala, 0, 0);
      const d = (ev as CustomEvent<{ poder: Poder; x: number; y: number }>).detail;
      efeitos.push({ ...d, inicio: performance.now(), semente: Array.from({ length: 60 }, Math.random) });
      if (!quadro) quadro = requestAnimationFrame(passo);
    };

    window.addEventListener(EVENTO, novo);
    return () => { window.removeEventListener(EVENTO, novo); cancelAnimationFrame(quadro); };
  }, []);

  return <canvas ref={tela} className="poderes" aria-hidden="true" />;
}

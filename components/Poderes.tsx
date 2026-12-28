"use client";

import { useEffect, useRef } from "react";
import type { Poder } from "@/lib/cronoverso";

const EVENTO = "cronoverso:poder";

/** Dispara um efeito na tela, no ponto do clique. */
export function usarPoder(poder: Poder, x: number, y: number) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { poder, x, y } }));
}

const CORES: Record<Poder, string> = {
  repulsor: "#35d0ee", raio: "#ffd21f", teia: "#fffdf6", magia: "#f28c0f", caos: "#e8262f",
  escudo: "#3b7bff", po: "#b98cf0", foton: "#ffd21f", impacto: "#ff5a1f",
};
const GRITOS: Record<Poder, string> = {
  repulsor: "ZUUM!", raio: "KRAKOOM!", teia: "FLIT!", magia: "VUUSH!", caos: "KRZZT!",
  escudo: "KLANG!", po: "SNAP!", foton: "FWOOM!", impacto: "POW!",
};
const TINTA = "#141218";

type Efeito = { poder: Poder; x: number; y: number; inicio: number; semente: number[] };

/** Traço de gibi: contorno preto grosso por baixo da cor. */
function tracar(c: CanvasRenderingContext2D, cor: string, caminho: () => void) {
  c.beginPath(); caminho();
  c.strokeStyle = TINTA; c.lineWidth = 9; c.stroke();
  c.strokeStyle = cor; c.lineWidth = 4; c.stroke();
}

function desenhar(c: CanvasRenderingContext2D, e: Efeito, t: number) {
  const { x, y, poder, semente } = e;
  const cor = CORES[poder];
  const solta = 1 - (1 - Math.min(t * 1.6, 1)) ** 3;
  c.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
  c.lineJoin = "round";
  const anel = (r: number) => tracar(c, cor, () => c.arc(x, y, r, 0, Math.PI * 2));

  if (poder === "teia") {
    const raio = 140 * solta;
    tracar(c, cor, () => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        c.moveTo(x, y); c.lineTo(x + Math.cos(a) * raio, y + Math.sin(a) * raio);
      }
      for (let v = 1; v <= 3; v++) {
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * Math.PI * 2, r = (raio * v) / 3.3;
          c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
      }
    });
  } else if (poder === "magia" || poder === "escudo" || poder === "repulsor") {
    if (poder === "magia") c.setLineDash([16, 10]);
    [130, 90, 52].forEach((r) => anel(r * solta));
    c.setLineDash([]);
  } else {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + semente[i] * 0.4;
      const d1 = 55 * solta + t * 40, d2 = (90 + semente[i + 14] * 70) * solta + t * 30;
      tracar(c, cor, () => {
        c.moveTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1);
        if (poder === "raio" || poder === "caos") {
          const meio = (d1 + d2) / 2;
          c.lineTo(x + Math.cos(a + 0.16) * meio, y + Math.sin(a + 0.16) * meio);
        }
        c.lineTo(x + Math.cos(a) * d2, y + Math.sin(a) * d2);
      });
    }
  }

  // Balão de estouro com a onomatopeia.
  const escala = t < 0.18 ? (t / 0.18) * 1.25 : 1.25 - Math.min((t - 0.18) * 2, 0.25);
  c.save();
  c.translate(Math.min(Math.max(x, 80), innerWidth - 80), Math.max(y - 30, 60));
  c.rotate(-0.12 + semente[50] * 0.24);
  c.scale(escala, escala);
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r = i % 2 ? 0.72 : 1;
    c[i ? "lineTo" : "moveTo"](Math.cos(a) * 72 * r, Math.sin(a) * 46 * r);
  }
  c.closePath();
  c.fillStyle = poder === "raio" || poder === "foton" ? "#e8262f" : "#ffd21f";
  c.fill(); c.strokeStyle = TINTA; c.lineWidth = 4; c.stroke();
  c.font = "30px Bangers, system-ui";
  c.textAlign = "center"; c.textBaseline = "middle";
  c.lineWidth = 6; c.strokeText(GRITOS[poder], 0, 2);
  c.fillStyle = "#fffdf6"; c.fillText(GRITOS[poder], 0, 2);
  c.restore();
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

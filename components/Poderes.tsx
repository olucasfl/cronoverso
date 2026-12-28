"use client";

import { semMovimento } from "@/lib/preferencias";
import { useEffect, useRef } from "react";
import { COR_PODER, type Poder } from "@/lib/cronoverso";

const EVENTO = "cronoverso:poder";

/** Dispara um efeito na tela, no ponto do clique. */
export function usarPoder(poder: Poder, x: number, y: number) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { poder, x, y } }));
}

const GRITOS: Record<Poder, string> = {
  repulsor: "ZUUM!", raio: "KRAKOOM!", teia: "FLIT!", magia: "VUUSH!", caos: "KRZZT!",
  escudo: "KLANG!", po: "SNAP!", foton: "FWOOM!", impacto: "POW!",
};

type Efeito = { poder: Poder; x: number; y: number; inicio: number; semente: number[] };

/** Traço de energia: halo colorido e miolo branco. */
function tracar(c: CanvasRenderingContext2D, cor: string, caminho: () => void, grossura = 5) {
  c.beginPath();
  caminho();
  // Brilho feito com traços sobrepostos: shadowBlur travava os quadros.
  const forca = c.globalAlpha;
  c.strokeStyle = cor; c.globalAlpha = forca * 0.25; c.lineWidth = grossura * 3.5; c.stroke();
  c.globalAlpha = forca; c.lineWidth = grossura; c.stroke();
  c.strokeStyle = "#ffffff"; c.lineWidth = grossura * 0.35; c.stroke();
}

function desenhar(c: CanvasRenderingContext2D, e: Efeito, t: number) {
  const { x, y, poder, semente } = e;
  const cor = COR_PODER[poder];
  const solta = 1 - (1 - t) ** 4;
  const some = (1 - t) ** 1.5;
  const sorte = (i: number) => semente[i % semente.length];
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = some;

  // Clarão e onda de choque.
  c.fillStyle = cor;
  c.beginPath(); c.arc(x, y, 30 * (1 - t), 0, Math.PI * 2); c.fill();
  tracar(c, cor, () => c.arc(x, y, 150 * solta, 0, Math.PI * 2), 3 * some + 1);

  if (poder === "raio" || poder === "caos") {
    for (let i = 0; i < 7; i++) {
      const ang = sorte(i) * Math.PI * 2;
      tracar(c, cor, () => {
        c.moveTo(x, y);
        for (let p = 1; p <= 7; p++) {
          const d = p * 28 * solta, desvio = (sorte(i * 7 + p + Math.floor(t * 14)) - 0.5) * 46;
          c.lineTo(x + Math.cos(ang) * d - Math.sin(ang) * desvio, y + Math.sin(ang) * d + Math.cos(ang) * desvio);
        }
      }, 4);
    }
  } else if (poder === "teia") {
    const raio = 150 * solta;
    tracar(c, "#dfe6ee", () => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        c.moveTo(x, y); c.lineTo(x + Math.cos(a) * raio, y + Math.sin(a) * raio);
      }
      for (let v = 1; v <= 4; v++) for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 2, r = (raio * v) / 4.3;
        c[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
    }, 2.4);
  } else if (poder === "magia" || poder === "escudo" || poder === "repulsor") {
    if (poder === "magia") { c.setLineDash([18, 9]); c.lineDashOffset = t * 160; }
    [118, 82, 46].forEach((r) => tracar(c, cor, () => c.arc(x, y, r * solta, 0, Math.PI * 2), 3));
    c.setLineDash([]);
  }

  // Faíscas com gravidade.
  for (let i = 0; i < 46; i++) {
    const a = sorte(i) * Math.PI * 2, v = 60 + sorte(i + 17) * 170;
    const px = x + Math.cos(a) * v * solta, py = y + Math.sin(a) * v * solta + (poder === "po" ? -60 : 70) * t * t;
    tracar(c, cor, () => { c.moveTo(px, py); c.lineTo(px - Math.cos(a) * 14 * some, py - Math.sin(a) * 14 * some); }, 1 + sorte(i + 31) * 2.5);
  }

  // Toque de gibi: a onomatopeia.
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = t < 0.65 ? 1 : (1 - t) / 0.35;
  c.save();
  c.translate(Math.min(Math.max(x, 90), innerWidth - 90), Math.max(y - 64, 50));
  c.rotate(-0.14 + sorte(50) * 0.1);
  const escala = 1 + Math.max(0, 0.16 - t) * 4;
  c.scale(escala, escala);
  c.font = "italic 900 42px 'Saira Condensed', system-ui";
  c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  c.lineWidth = 8; c.strokeStyle = "#08090b"; c.strokeText(GRITOS[poder], 0, 0);
  c.fillStyle = "#ffffff"; c.fillText(GRITOS[poder], 0, 0);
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
      efeitos = efeitos.filter((e) => agora - e.inicio < 900);
      efeitos.forEach((e) => { c.save(); desenhar(c, e, Math.max(0, agora - e.inicio) / 900); c.restore(); });
      quadro = efeitos.length ? requestAnimationFrame(passo) : 0;
    };

    const novo = (ev: Event) => {
      if (semMovimento()) return;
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

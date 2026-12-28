import type { Titulo } from "@/lib/cronoverso";

export const COR_FASE: Record<number, string> = {
  1: "#e8262f",
  2: "#1f4fd8",
  3: "#f28c0f",
  4: "#7a35c9",
  5: "#0f9d6b",
  6: "#d81b72",
};

export const corDaFase = (fase: number | null) => COR_FASE[fase ?? 1] ?? COR_FASE[1];

// FNV-1a: ids parecidos geram desenhos bem diferentes.
const hash = (texto: string) =>
  [...texto].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

const estrela = (cx: number, cy: number, pontas: number, fora: number, dentro: number) =>
  Array.from({ length: pontas * 2 }, (_, i) => {
    const a = (i / (pontas * 2)) * Math.PI * 2;
    const r = i % 2 ? dentro : fora;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

/** Capa original em estilo de gibi: não usa pôster nem arte de terceiros. */
export function Capa({ titulo, className = "" }: { titulo: Titulo; className?: string }) {
  const cor = corDaFase(titulo.fase);
  const semente = hash(titulo.id);
  const cx = 30 + (semente % 41);
  const cy = 58 + ((semente >>> 8) % 30);
  const pontas = 8 + ((semente >>> 16) % 7);

  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <rect width="100" height="150" fill={cor} />
      {/* linhas de ação saindo do centro */}
      <g stroke="#141218" strokeOpacity="0.35">
        {Array.from({ length: 22 }, (_, i) => {
          const a = (i / 22) * Math.PI * 2 + (semente % 7);
          return <line key={i} x1={cx + Math.cos(a) * 30} y1={cy + Math.sin(a) * 30} x2={cx + Math.cos(a) * 140} y2={cy + Math.sin(a) * 140} strokeWidth={1 + (i % 3)} />;
        })}
      </g>
      <polygon points={estrela(cx, cy, pontas, 32, 19)} fill="#ffd21f" stroke="#141218" strokeWidth="3" strokeLinejoin="round" />
      <polygon points={estrela(cx, cy, 4 + (semente % 3), 13, 5)} fill="#fffdf6" stroke="#141218" strokeWidth="2" />
      {/* faixa do número, como em uma edição */}
      <polygon points="0,0 100,0 100,24 0,32" fill="#fffdf6" stroke="#141218" strokeWidth="3" />
      <text x="7" y="19" fill="#141218" fontSize="17" fontFamily="var(--font-titulo)">
        FASE {titulo.fase ?? "?"}
      </text>
      <polygon points="0,126 100,116 100,150 0,150" fill="#141218" />
      <text x="50" y="143" textAnchor="middle" fill="#fffdf6" fontSize="15" fontFamily="var(--font-titulo)">
        {titulo.tipo === "filme" ? "FILME" : titulo.tipo === "serie" ? "SÉRIE" : "ESPECIAL"} {titulo.lancamento.slice(0, 4)}
      </text>
    </svg>
  );
}

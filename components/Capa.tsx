import type { Titulo } from "@/lib/cronoverso";

export const COR_FASE: Record<number, [string, string]> = {
  1: ["#ff5a36", "#5c1206"],
  2: ["#2fb7ff", "#08264f"],
  3: ["#ffc233", "#5a2a00"],
  4: ["#b36bff", "#2a0a52"],
  5: ["#22d8a0", "#053a33"],
  6: ["#ff3d7f", "#4a0526"],
};

export const corDaFase = (fase: number | null) => COR_FASE[fase ?? 1] ?? COR_FASE[1];

// FNV-1a: ids parecidos geram desenhos bem diferentes.
const hash = (texto: string) =>
  [...texto].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

/** Capa original, desenhada a partir do título: não usa pôster nem arte de terceiros. */
export function Capa({ titulo, className = "" }: { titulo: Titulo; className?: string }) {
  const [clara, escura] = corDaFase(titulo.fase);
  const semente = hash(titulo.id);
  const cx = 18 + (semente % 65);
  const cy = 20 + ((semente >>> 8) % 90);
  const giro = (semente >>> 16) % 180;
  const gradiente = `g-${titulo.id}`;

  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={gradiente} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={clara} />
          <stop offset="0.62" stopColor={escura} />
          <stop offset="1" stopColor="#07060b" />
        </linearGradient>
      </defs>
      <rect width="100" height="150" fill={`url(#${gradiente})`} />
      <g fill="none" stroke="#fff" transform={`rotate(${giro} ${cx} ${cy})`}>
        {[10, 19, 30, 43, 58].map((r, i) => (
          <ellipse key={r} cx={cx} cy={cy} rx={r} ry={r * (0.25 + ((semente >>> i) % 5) * 0.16)} opacity={0.36 - i * 0.05} strokeWidth="0.6" />
        ))}
      </g>
      <circle cx={cx} cy={cy} r="3.2" fill="#fff" opacity="0.9" />
      <text x="8" y="142" fill="#fff" opacity="0.22" fontSize="30" fontWeight="800" fontFamily="var(--font-titulo)">
        F{titulo.fase ?? "?"}
      </text>
    </svg>
  );
}

import type { Personagem, Poder } from "@/lib/cronoverso";

const COR: Record<Poder, string> = {
  repulsor: "#22b8d6", raio: "#5b7cff", teia: "#e0353f", magia: "#f08c00", caos: "#d6134a",
  escudo: "#2f6fe0", po: "#8a5cc2", foton: "#d9a400", impacto: "#e2571e",
};
export const corDoPoder = (p: Poder) => COR[p];

/** Retrato abstrato original: iniciais e um símbolo do tipo de poder. */
export function Emblema({ personagem }: { personagem: Personagem }) {
  const iniciais = personagem.codinome.split(/\s+/).filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join("");
  const lados = 3 + (personagem.id.length % 5);
  const pontos = Array.from({ length: lados }, (_, i) => {
    const a = (i / lados) * Math.PI * 2 - Math.PI / 2;
    return `${50 + Math.cos(a) * 38},${50 + Math.sin(a) * 38}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 100 100" className="emblema" style={{ "--cor": corDoPoder(personagem.poder) } as React.CSSProperties} aria-hidden="true">
      <circle cx="50" cy="50" r="49" fill="var(--cor)" opacity="0.18" />
      <polygon className="gira" points={pontos} fill="none" stroke="var(--cor)" strokeWidth="2" />
      <circle cx="50" cy="50" r="27" fill="var(--cor)" />
      <text x="50" y="59" textAnchor="middle" fontSize="25" fontWeight="800" fill="#fff" fontFamily="var(--font-titulo)">{iniciais}</text>
    </svg>
  );
}

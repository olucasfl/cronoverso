import type { Personagem, Poder } from "@/lib/cronoverso";

const COR: Record<Poder, string> = {
  repulsor: "#12a5c4", raio: "#1f4fd8", teia: "#e8262f", magia: "#f28c0f", caos: "#c4103f",
  escudo: "#2a62c9", po: "#7a35c9", foton: "#e0a800", impacto: "#e2571e",
};
export const corDoPoder = (p: Poder) => COR[p];

/** Selo original de gibi: estouro, iniciais e contorno preto. */
export function Emblema({ personagem }: { personagem: Personagem }) {
  const iniciais = personagem.codinome.split(/\s+/).filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join("");
  const pontas = 9 + (personagem.id.length % 6);
  const pontos = Array.from({ length: pontas * 2 }, (_, i) => {
    const a = (i / (pontas * 2)) * Math.PI * 2;
    const r = i % 2 ? 37 : 48;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="0 0 100 100" className="emblema" aria-hidden="true">
      <polygon className="gira" points={pontos} fill="#ffd21f" stroke="#141218" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="50" cy="50" r="30" fill={corDoPoder(personagem.poder)} stroke="#141218" strokeWidth="3.5" />
      <text x="50" y="61" textAnchor="middle" fontSize="31" fill="#fffdf6" stroke="#141218" strokeWidth="4" paintOrder="stroke" fontFamily="var(--font-titulo)">{iniciais}</text>
    </svg>
  );
}

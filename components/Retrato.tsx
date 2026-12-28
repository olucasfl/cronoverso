import Image from "next/image";
import { COR_PODER, type Personagem } from "@/lib/cronoverso";
import { IMAGEM_HEROI } from "@/lib/imagens";

export function Retrato({ personagem }: { personagem: Personagem }) {
  const imagem = IMAGEM_HEROI[personagem.id];
  if (imagem) return <Image src={imagem} alt="" width={480} height={640} className="retrato-img" unoptimized referrerPolicy="no-referrer" />;
  return (
    <span className="retrato-img sem-imagem" style={{ "--cor": COR_PODER[personagem.poder] } as React.CSSProperties} aria-hidden="true">
      <strong>{personagem.codinome}</strong>
    </span>
  );
}

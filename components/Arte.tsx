"use client";

import Image from "next/image";
import { useState } from "react";

/** Arte do personagem; sem imagem, ou se ela não carregar, entra o cartão com o nome. */
export function Arte({ src, nome, alt = "", grande = false }: { src?: string; nome: string; alt?: string; grande?: boolean }) {
  const [falhou, setFalhou] = useState(false);
  if (src && !falhou)
    return <Image src={src} alt={alt} width={480} height={grande ? 640 : 720} className="retrato-img" loading="lazy" unoptimized referrerPolicy="no-referrer" onError={() => setFalhou(true)} />;
  return (
    <span className="retrato-img sem-imagem sem-arte" aria-hidden="true">
      <svg viewBox="0 0 48 48"><path d="M24 4l4.5 15.5L44 24l-15.5 4.5L24 44l-4.5-15.500L4 24l15.500-4.500zM39 6v8M35 10h8" /></svg>
      <strong>{nome}</strong>
    </span>
  );
}

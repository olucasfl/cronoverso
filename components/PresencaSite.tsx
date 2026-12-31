"use client";

import { useEffect, useState } from "react";
import { useSessao } from "@/lib/conta";
import { meuId } from "@/lib/arena/online/salas";
import { usePresenca } from "@/lib/arena/online/useSala";

/** Marca quem está logado como online em qualquer página: sem isso, amigo navegando pela Trilha aparecia como "Ausente". */
export function PresencaSite() {
  const logado = !!useSessao();
  const [eu, setEu] = useState<string | null>(null);
  useEffect(() => {
    if (!logado) { const t = setTimeout(() => setEu(null), 0); return () => clearTimeout(t); }
    let vivo = true;
    void meuId().then((id) => { if (vivo) setEu(id); });
    return () => { vivo = false; };
  }, [logado]);
  usePresenca("site", eu);
  return null;
}

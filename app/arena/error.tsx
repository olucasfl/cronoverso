"use client";

import { useEffect } from "react";
import Link from "next/link";

/** Rede de segurança da Arena: qualquer erro inesperado vira uma tela com saída, não uma página em branco. */
export default function ErroDaArena({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("[arena] erro não tratado:", error); }, [error]);
  return (
    <main role="alert" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#070b14", color: "#e8ecf4", padding: "1.5rem", textAlign: "center" }}>
      <div style={{ display: "grid", gap: "1rem", justifyItems: "center", maxWidth: "28rem" }}>
        <h1 style={{ margin: 0, fontSize: "1.6rem" }}>A Arena parou de funcionar</h1>
        <p style={{ margin: 0, opacity: 0.8 }}>Algo inesperado aconteceu. Seu progresso e suas preferências estão guardados. Tente abrir a Arena de novo.</p>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
          <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 1.2rem", borderRadius: 999, border: 0, background: "#ffc21a", color: "#10131a", fontWeight: 800, cursor: "pointer" }}>Tentar de novo</button>
          <Link href="/" style={{ minHeight: 44, display: "inline-grid", placeItems: "center", padding: "0 1.2rem", borderRadius: 999, border: "1.5px solid #ffffff55", color: "#fff", textDecoration: "none" }}>Voltar ao início</Link>
        </div>
      </div>
    </main>
  );
}

"use client";

import { useState, useSyncExternalStore } from "react";
import { useVistos } from "@/lib/progresso";

const semMudanca = () => () => {};

export function Conectar() {
  const { vistos } = useVistos();
  const origem = useSyncExternalStore(semMudanca, () => location.origin, () => "");
  const [copiado, setCopiado] = useState("");
  const endereco = `${origem}/api/mcp${vistos.size ? `?vistos=${[...vistos].join(",")}` : ""}`;

  return (
    <main className="pagina">
      <p className="sobrelinha">Sua IA no sofá</p>
      <h1>Conectar</h1>
      <p className="intro">
        Ligue o Cronoverso à sua IA por MCP e pergunte durante o filme: &quot;quem é esse?&quot;, &quot;o que preciso lembrar?&quot;. Ela só lê a base.
      </p>
      <section className="conector">
        <p className="meta">Endereço do conector, já com os {vistos.size} títulos que você marcou:</p>
        <code>{endereco}</code>
        <button type="button" className="botao" onClick={() => navigator.clipboard.writeText(endereco).then(() => setCopiado(endereco))}>
          {copiado === endereco ? "Copiado" : "Copiar"}
        </button>
        <p className="meta">
          No Claude: Configurações, Conectores, Adicionar conector personalizado. No Claude Code: <code>claude mcp add --transport http cronoverso &quot;{endereco}&quot;</code>
        </p>
        <p className="meta">Marcou mais filmes depois? Copie de novo, ou só diga à IA o que assistiu. O app do Claude precisa do site publicado; no computador, o Claude Code também alcança o endereço local.</p>
      </section>
    </main>
  );
}

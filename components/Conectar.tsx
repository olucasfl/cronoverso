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
      <div className="conectar-grade">
        <section className="conector">
          <p className="meta">Endereço do conector{vistos.size === 0 ? "" : vistos.size === 1 ? ", já com 1 título que você marcou" : `, já com os ${vistos.size} títulos que você marcou`}:</p>
          <code>{endereco}</code>
          <p className="meta">Marcou mais um título? Troque o endereço no conector: ele só sabe o que está escrito nele.</p>
          <button type="button" className="botao" onClick={() => navigator.clipboard.writeText(endereco).then(() => setCopiado(endereco))}>
            {copiado === endereco ? "Copiado" : "Copiar"}
          </button>
          <p className="meta">Marcou mais filmes depois? Copie de novo, ou só diga à IA o que assistiu.</p>
        </section>
        <section className="passos">
          <h2>Como ligar</h2>
          <ol>
            <li><b>No app do Claude</b><span>Configurações, Conectores, Adicionar conector personalizado. Cole o endereço. Precisa do site publicado.</span></li>
            <li><b>No Claude Code</b><code>claude mcp add --transport http cronoverso &quot;{endereco}&quot;</code><span>No computador, também alcança o endereço local.</span></li>
          </ol>
          <h2>Experimente perguntar</h2>
          <ul className="perguntas">
            <li>&quot;Quem é esse?&quot;</li>
            <li>&quot;O que preciso lembrar antes deste filme?&quot;</li>
          </ul>
        </section>
      </div>
    </main>
  );
}

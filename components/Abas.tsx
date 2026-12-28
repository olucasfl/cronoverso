"use client";

/** Abas acessíveis (setas do teclado trocam). Ficam presas no topo ao rolar. */
export function Abas<T extends string>({ rotulo, abas, atual, aoMudar }: { rotulo: string; abas: [T, string][]; atual: T; aoMudar: (id: T) => void }) {
  return (
    <div
      className="abas"
      role="tablist"
      aria-label={rotulo}
      onKeyDown={(e) => {
        const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!passo) return;
        const i = (abas.findIndex(([id]) => id === atual) + passo + abas.length) % abas.length;
        aoMudar(abas[i][0]);
        (e.currentTarget.children[i] as HTMLElement).focus();
      }}
    >
      {abas.map(([id, nome]) => (
        <button key={id} type="button" role="tab" id={`aba-${id}`} aria-selected={atual === id} aria-controls="painel" tabIndex={atual === id ? 0 : -1} onClick={() => aoMudar(id)}>
          {nome}
        </button>
      ))}
    </div>
  );
}

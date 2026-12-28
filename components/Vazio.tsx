/** Busca ou filtro sem resultado, com a saída à mão. */
export function Vazio({ texto, limpar }: { texto: string; limpar: () => void }) {
  return (
    <div className="vazio" role="status">
      <p>{texto}</p>
      <button type="button" onClick={limpar}>Limpar filtros</button>
    </div>
  );
}

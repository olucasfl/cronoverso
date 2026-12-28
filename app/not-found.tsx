import Link from "next/link";

export const metadata = { title: "Página não encontrada · Cronoverso" };

export default function NaoEncontrada() {
  return (
    <main className="pagina">
      <p className="sobrelinha">Erro 404</p>
      <h1>Página não encontrada</h1>
      <p className="intro">Esse endereço não existe no Cronoverso.</p>
      <p><Link href="/" className="botao-guia">← Voltar para a trilha</Link></p>
    </main>
  );
}

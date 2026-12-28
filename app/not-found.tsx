import Link from "next/link";

export const metadata = { title: "Página não encontrada · Cronoverso" };

const ATALHOS = [
  { href: "/", nome: "Trilha", texto: "Filmes e séries na ordem certa." },
  { href: "/personagens", nome: "Personagens", texto: "Quem é quem, nas telas e nos quadrinhos." },
  { href: "/cronologia", nome: "Cronologia", texto: "Os fatos na ordem do universo." },
  { href: "/quadrinhos", nome: "Quadrinhos", texto: "Por onde começar a ler." },
];

export default function NaoEncontrada() {
  return (
    <main className="pagina">
      <p className="sobrelinha">Erro 404</p>
      <h1>Página não encontrada</h1>
      <p className="intro">Esse endereço não existe no Cronoverso. Escolha para onde ir.</p>
      <ul className="atalhos">
        {ATALHOS.map((a) => (
          <li key={a.href}>
            <Link href={a.href}><b>{a.nome} →</b><span>{a.texto}</span></Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

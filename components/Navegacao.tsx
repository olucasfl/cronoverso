"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const DESTINOS = [
  { href: "/", nome: "Trilha", desenho: "M5 4v16M5 7h10M5 12h14M5 17h8" },
  { href: "/personagens", nome: "Personagens", desenho: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c1-5 15-5 16 0" },
];

/** Celular: barra embaixo. Tablet: trilho de ícones. Computador: menu lateral. */
export function Navegacao() {
  const rota = usePathname();
  const atual = (href: string) => (href === "/" ? rota === "/" || rota.startsWith("/titulo") : rota.startsWith(href));
  return (
    <nav className="menu" aria-label="Principal">
      <b className="menu-marca">Cronoverso</b>
      {DESTINOS.map((d) => (
        <Link key={d.href} href={d.href} aria-current={atual(d.href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d.desenho} /></svg>
          <span>{d.nome}</span>
        </Link>
      ))}
    </nav>
  );
}

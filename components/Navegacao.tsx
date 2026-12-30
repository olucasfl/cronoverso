"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const DESTINOS = [
  { href: "/", nome: "Trilha", desenho: "M5 4v16M5 7h10M5 12h14M5 17h8" },
  { href: "/buscar", nome: "Buscar", desenho: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21" },
  { href: "/cronologia", nome: "Cronologia", desenho: "M12 3v18M12 7h7M12 12H5M12 17h7" },
  { href: "/personagens", nome: "Personagens", desenho: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c1-5 15-5 16 0" },
  { href: "/ranking", nome: "Ranking", desenho: "M4 20v-6h4v6M10 20V4h4v16M16 20v-10h4v10" },
  { href: "/arena", nome: "Arena", desenho: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v8M8.5 12h7" },
  { href: "/social", nome: "Social", desenho: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6.5 9c.8-4.5 12.2-4.5 13 0M17 5a3 3 0 0 1 0 6M18.5 14.5c1.8.6 2.8 2.2 3 4.5" },
  { href: "/conta", nome: "Conta", desenho: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm-6 12c2-4 10-4 12 0" },
];

/** A Arena tem item próprio (e um banner na Home), para ser achada sem passar pela Conta.
 * Celular: barra embaixo. Tablet: trilho de ícones. Computador: menu lateral. */
export function Navegacao() {
  const rota = usePathname();
  const atual = (href: string) => (href === "/" ? rota === "/" || rota.startsWith("/titulo") : rota.startsWith(href));
  return (
    <nav className="menu" aria-label="Principal">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="menu-marca" src="/marca/horizontal-tema-escuro.svg" alt="Cronoverso" />
      {DESTINOS.map((d) => (
        <Link key={d.href} href={d.href} aria-current={atual(d.href) ? "page" : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d.desenho} /></svg>
          <span>{d.nome}</span>
        </Link>
      ))}
    </nav>
  );
}

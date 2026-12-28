import { Suspense } from "react";
import { Busca } from "@/components/Busca";

export const metadata = { title: "Buscar · Cronoverso" };

export default function Pagina() {
  return (
    <Suspense fallback={<main className="pagina"><h1>Buscar</h1></main>}>
      <Busca />
    </Suspense>
  );
}

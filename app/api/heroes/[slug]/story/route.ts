import gravadas from "@/data/historias.json";
import { buscarHistoria, criarPedir, type Historia } from "@/lib/wiki";

export const revalidate = 2592000;
const TRINTA_DIAS = 2592000;

export async function GET(pedido: Request, { params }: { params: Promise<{ slug: string }> }) {
  const gravada = (gravadas as unknown as Record<string, Historia>)[(await params).slug];
  if (gravada) return Response.json(gravada, { headers: { "Cache-Control": `public, s-maxage=${TRINTA_DIAS}` } });
  const nome = new URL(pedido.url).searchParams.get("name")?.trim() ?? "";
  if (!nome || nome.length > 60 || /[|#<>[\]{}]/.test(nome)) return Response.json({ erro: "nome inválido" }, { status: 400 });
  try {
    const historia = await buscarHistoria(nome, criarPedir({ next: { revalidate: TRINTA_DIAS } } as RequestInit));
    return Response.json(historia, { headers: { "Cache-Control": `public, s-maxage=${TRINTA_DIAS}, stale-while-revalidate=86400` } });
  } catch (e) {
    console.warn("História:", nome, "-", (e as Error).message);
    // Erro não é guardado: a próxima visita tenta de novo.
    return Response.json({ erro: "fonte indisponível" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

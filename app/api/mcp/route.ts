import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { criarServidor } from "@/lib/mcp";

export const dynamic = "force-dynamic";

// Sem sessão: cada chamada monta o servidor, o que cabe bem em função serverless.
export async function POST(pedido: Request) {
  const vistos = (new URL(pedido.url).searchParams.get("vistos") ?? "").split(",").filter(Boolean).slice(0, 200);
  const transporte = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await criarServidor(vistos).connect(transporte);
  return transporte.handleRequest(pedido);
}

const soPost = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const GET = soPost;
export const DELETE = soPost;

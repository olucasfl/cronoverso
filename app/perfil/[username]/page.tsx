import { PerfilPublico } from "@/components/PerfilPublico";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return { title: `@${decodeURIComponent(username)} · Cronoverso` };
}

export default async function Pagina({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return <PerfilPublico username={decodeURIComponent(username)} />;
}

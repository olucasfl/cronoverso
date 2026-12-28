import { Abertura } from "@/components/Abertura";
import { Sincronia } from "@/components/Sincronia";
import type { Metadata, Viewport } from "next";
import "@fontsource/saira-condensed/600.css";
import "@fontsource/saira-condensed/800.css";
import "@fontsource/saira-condensed/900.css";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/700.css";
import "./globals.css";
import { Navegacao } from "@/components/Navegacao";
import { Poderes } from "@/components/Poderes";
import { RegistrarSW } from "@/components/RegistrarSW";

export const metadata: Metadata = {
  title: "Cronoverso",
  description: "Filmes e séries de super-heróis na ordem certa, sem spoiler.",
  appleWebApp: { capable: true, title: "Cronoverso", statusBarStyle: "black-translucent" },
  icons: { icon: "/icone.svg", apple: "/icone-192.png" },
};

// viewportFit "cover" libera as variáveis de área segura (notch e barra do aparelho).
export const viewport: Viewport = { themeColor: "#08090b", colorScheme: "dark", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <Abertura />
        <div className="nevoa" aria-hidden="true" />
        <a href="#conteudo" className="pular">Pular para o conteúdo</a>
        <Navegacao />
        <div className="conteudo" id="conteudo" tabIndex={-1}>{children}</div>
        <Poderes />
        <RegistrarSW />
        <Sincronia />
      </body>
    </html>
  );
}

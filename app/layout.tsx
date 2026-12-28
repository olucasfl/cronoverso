import type { Metadata, Viewport } from "next";
import "@fontsource/bangers";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/700.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/800.css";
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
export const viewport: Viewport = { themeColor: "#141218", colorScheme: "light", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <div className="abertura" aria-hidden="true">
          <p>Cronoverso</p>
        </div>
        <div className="nevoa" aria-hidden="true" />
        <Navegacao />
        <div className="conteudo">{children}</div>
        <Poderes />
        <RegistrarSW />
      </body>
    </html>
  );
}

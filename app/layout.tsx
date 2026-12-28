import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/geist";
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
export const viewport: Viewport = { themeColor: "#07060b", colorScheme: "dark", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <div className="abertura" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="46" pathLength="1" />
            <circle cx="60" cy="60" r="32" pathLength="1" />
            <circle cx="60" cy="60" r="18" pathLength="1" />
          </svg>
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

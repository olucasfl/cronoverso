import { Abertura } from "@/components/Abertura";
import { AvisosSociais } from "@/components/AvisosSociais";
import { ConviteToast } from "@/components/ConviteToast";
import { PresencaSite } from "@/components/PresencaSite";
import { EscolherUsername } from "@/components/EscolherUsername";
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
  appleWebApp: {
    capable: true,
    title: "Cronoverso",
    statusBarStyle: "black-translucent",
    // O iPhone só usa a imagem cujo tamanho bate com o do aparelho.
    startupImage: ([[750, 1334, 375, 667, 2], [1170, 2532, 390, 844, 3], [1179, 2556, 393, 852, 3], [1290, 2796, 430, 932, 3], [2048, 2732, 1024, 1366, 2]] as const).map(([w, h, l, a, d]) => ({
      url: `/marca/abertura-${w}x${h}.png`,
      media: `(device-width: ${l}px) and (device-height: ${a}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)`,
    })),
  },
  icons: {
    icon: [{ url: "/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icone.svg", type: "image/svg+xml" }],
    apple: "/apple-touch-icon.png",
  },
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
        <EscolherUsername />
        <PresencaSite />
        {/* uma coluna só: convite e pedido de amizade nunca ficam um por cima do outro */}
        <div className="avisos-globais">
          <ConviteToast />
          <AvisosSociais />
        </div>
      </body>
    </html>
  );
}

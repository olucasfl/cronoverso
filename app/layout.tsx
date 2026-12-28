import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/geist";
import "./globals.css";
import { RegistrarSW } from "@/components/RegistrarSW";

export const metadata: Metadata = {
  title: "Cronoverso",
  description: "Filmes e séries de super-heróis na ordem certa, sem spoiler.",
  icons: { icon: "/icone.svg", apple: "/icone-192.png" },
};

export const viewport: Viewport = { themeColor: "#07060b", colorScheme: "dark" };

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
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}

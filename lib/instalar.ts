"use client";

import { useSyncExternalStore } from "react";

// O navegador avisa uma única vez que dá para instalar, em qualquer tela: o aviso fica guardado aqui.
type Convite = Event & { prompt: () => Promise<unknown> };
let convite: Convite | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());

export function guardarConvite() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    convite = e as Convite;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    convite = null;
    avisar();
  });
}

export async function instalar() {
  await convite?.prompt();
  convite = null; // o convite só vale uma vez
  avisar();
}

export type Instalacao = "instalado" | "pronto" | "ios" | "menu";

const estado = (): Instalacao => {
  if (window.matchMedia("(display-mode: standalone)").matches) return "instalado";
  if (convite) return "pronto";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "menu";
};

export const useInstalacao = () =>
  useSyncExternalStore(
    (o) => {
      ouvintes.add(o);
      return () => ouvintes.delete(o);
    },
    estado,
    () => "menu" as Instalacao,
  );

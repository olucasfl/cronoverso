"use client";

import dynamic from "next/dynamic";

// A Arena usa WebGL e localStorage: só existe no navegador.
const ArenaShell = dynamic(() => import("./ArenaShell"), {
  ssr: false,
  loading: () => <main className="ar-boot" role="status">Abrindo a arena...</main>,
});

export default function ArenaLoader() {
  return <ArenaShell />;
}

"use client";

import dynamic from "next/dynamic";

const Sandbox = dynamic(() => import("./Sandbox"), { ssr: false, loading: () => <main className="ar-boot" role="status">Abrindo o campo de testes...</main> });

export default function SandboxLoader() {
  return <Sandbox />;
}

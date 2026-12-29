import Link from "next/link";

export function ExitLink() {
  return (
    <Link href="/" className="ar-exit" aria-label="Sair da arena e voltar ao Cronoverso">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
      <span>Sair da arena</span>
    </Link>
  );
}

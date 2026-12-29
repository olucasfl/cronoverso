import { Emblem } from "./Emblem";
import { HeroPhoto } from "./HeroPhoto";
import { ExitLink } from "./ExitLink";
import type { HeroDefinition } from "@/lib/arena/core/types";

interface Props { fraction: number; label: string; hero: HeroDefinition }

/** Tela de carregamento do jogo: céu iluminado, névoa, emblema metálico, barra fina no rodapé e dica do herói. */
export function LoadingScreen({ fraction, label, hero }: Props) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <div className="ar-loading" role="status" aria-live="polite" style={{ ["--cor" as string]: hero.cor }}>
      <div className="ar-load-sky" aria-hidden="true" />
      <div className="ar-load-cols" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="ar-load-mist" aria-hidden="true"><i /><i /></div>
      <div className="ar-load-top"><ExitLink /></div>

      <div className="ar-load-center">
        <svg className="ar-load-seal" viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <linearGradient id="ar-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f5f8ff" /><stop offset=".45" stopColor="#8d9db5" /><stop offset=".6" stopColor="#dfe7f3" /><stop offset="1" stopColor="#5d6b82" /></linearGradient>
          </defs>
          <polygon points="60,4 108,30 108,90 60,116 12,90 12,30" fill="rgba(8,14,26,.55)" stroke="url(#ar-metal)" strokeWidth="4" />
          <polygon points="60,16 98,36 98,84 60,104 22,84 22,36" fill="none" stroke="var(--cor)" strokeWidth="1.6" opacity=".9" />
          <path d="M60 30l9 18h20L73 59l6 21-19-12-19 12 6-21L31 48h20z" fill="url(#ar-metal)" />
        </svg>
        <small>Cronoverso apresenta</small>
        <h1>Arena de Heróis</h1>
      </div>

      <div className="ar-load-bottom">
        <div className="ar-tip">
          <span className="ar-tip-ico"><HeroPhoto hero={hero.id} fallback={<Emblem id={hero.id} />} /></span>
          <div><small>Dica tática · {hero.nome}</small><p>{hero.dica}</p></div>
        </div>
        <div className="ar-load-row"><span>{label}</span><b>{pct}%</b></div>
        <div className="ar-load-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Carregamento">
          <i style={{ transform: `scaleX(${pct / 100})` }} />
        </div>
      </div>
    </div>
  );
}

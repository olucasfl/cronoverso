"use client";
import { useState } from "react";
import { CANAIS, prefsPadrao, type AudioPrefs, type Canal } from "@/lib/arena/audio/mix";
import { soundEngine } from "@/lib/arena/audio/SoundEngine";

const NOMES: Record<Canal, string> = { geral: "Volume geral", musica: "Música (lobby e pódio)", efeitos: "Efeitos de combate", ui: "Interface" };

function Alto({ mudo }: { mudo: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
      {mudo ? <path d="M17 9l5 6M22 9l-5 6" /> : <><path d="M16.5 8.5a5 5 0 010 7" /><path d="M19 6a8.5 8.5 0 010 12" /></>}
    </svg>
  );
}

/** Painel de áudio: um slider por canal com porcentagem, mudo individual, restaurar padrão e tique ao soltar (efeitos/interface). */
export function AudioPanel({ audio, onAudio, onPreview, onReset }: { audio: AudioPrefs; onAudio(p: Partial<AudioPrefs>): void; onPreview(c: Canal): void; onReset(): void }) {
  return (
    <div className="ar-audio" role="group" aria-label="Configurações de áudio">
      {CANAIS.map((c) => {
        const mudo = audio.mudo[c];
        return (
          <div className="ar-audio-row" key={c} data-mudo={mudo ? "1" : "0"}>
            <button type="button" className="ar-audio-mute" aria-pressed={mudo} aria-label={`${mudo ? "Ativar" : "Silenciar"} ${NOMES[c].toLowerCase()}`} onClick={() => onAudio({ mudo: { ...audio.mudo, [c]: !mudo } })}><Alto mudo={mudo} /></button>
            <label>
              <span>{NOMES[c]} <b>{mudo ? "Mudo" : `${Math.round(audio[c] * 100)}%`}</b></span>
              <input type="range" min="0" max="100" step="1" value={Math.round(audio[c] * 100)} aria-label={NOMES[c]}
                onChange={(e) => onAudio({ [c]: Number(e.target.value) / 100 })}
                onPointerUp={() => { if (c === "efeitos" || c === "ui") onPreview(c); }}
                onKeyUp={(e) => { if ((c === "efeitos" || c === "ui") && e.key.startsWith("Arrow")) onPreview(c); }} />
            </label>
          </div>
        );
      })}
      <button type="button" className="ar-audio-reset" onClick={onReset}>Restaurar padrão</button>
    </div>
  );
}

/** Liga o painel ao motor compartilhado (lobby, fora da partida). */
export function useAudioDoMotor() {
  const [audio, setAudio] = useState<AudioPrefs>(() => (typeof window === "undefined" ? prefsPadrao() : soundEngine().prefs));
  return {
    audio,
    onAudio: (p: Partial<AudioPrefs>) => { const e = soundEngine(); e.resume(); e.setPrefs(p); setAudio(e.prefs); },
    onPreview: (c: Canal) => { const e = soundEngine(); e.resume(); e.preview(c); },
    onReset: () => { const e = soundEngine(); e.restaurarPadrao(); setAudio(e.prefs); },
  };
}

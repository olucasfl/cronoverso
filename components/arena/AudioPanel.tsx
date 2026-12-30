"use client";
import { useState } from "react";
import { CANAIS, prefsPadrao, type AudioPrefs, type Canal } from "@/lib/arena/audio/mix";
import { soundEngine } from "@/lib/arena/audio/SoundEngine";
import { Music, MousePointerClick, RotateCcw, Swords, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { Acao, Barra, Chave, Linha, Secao } from "./ui/Controles";

const NOMES: Record<Canal, string> = { geral: "Volume geral", musica: "Música", efeitos: "Efeitos de combate", ui: "Interface" };

const ICONE_CANAL: Record<Canal, LucideIcon> = { geral: Volume2, musica: Music, efeitos: Swords, ui: MousePointerClick };

/** Um ajuste por canal: barra com porcentagem, chave de mudo e tique ao soltar (efeitos/interface). Usa os controles padrão das Opções. */
export function AudioLinhas({ audio, onAudio, onPreview, onReset }: { audio: AudioPrefs; onAudio(p: Partial<AudioPrefs>): void; onPreview(c: Canal): void; onReset(): void }) {
  return (
    <Secao titulo="Volume">
      {CANAIS.map((c) => {
        const mudo = audio.mudo[c];
        return (
          <Linha key={c} Icone={mudo ? VolumeX : ICONE_CANAL[c]} titulo={NOMES[c]} valor={mudo ? "Mudo" : `${Math.round(audio[c] * 100)}%`} dica={`audio_${c}`}>
            <Barra valor={Math.round(audio[c] * 100)} min={0} max={100} rotulo={NOMES[c]} bloqueada={mudo}
              onChange={(v) => onAudio({ [c]: v / 100 })}
              onSoltar={() => { if (c === "efeitos" || c === "ui") onPreview(c); }} />
            <Chave ligado={!mudo} rotulo={`${NOMES[c]}: ${mudo ? "ativar" : "silenciar"}`} onChange={(v) => onAudio({ mudo: { ...audio.mudo, [c]: !v } })} />
          </Linha>
        );
      })}
      <Acao Icone={RotateCcw} onClick={onReset}>Restaurar padrão</Acao>
    </Secao>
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

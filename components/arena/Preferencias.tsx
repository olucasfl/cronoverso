"use client";

import { useState } from "react";
import { definirPref, FOV_LIMITES, prefs } from "@/lib/arena/prefs";
import { vibrador } from "@/lib/arena/vibrar";

/** Opções que o jogador liga e desliga, iguais no menu de pausa e no Esc online. `onAjustarToque` só existe no celular. */
export function Preferencias({ onAjustarToque }: { onAjustarToque?: () => void }) {
  const [v, setV] = useState(prefs.vibracao), [e, setE] = useState(prefs.efeitosCamera), [inv, setInv] = useState(prefs.invertirY), [fov, setFov] = useState(prefs.campoDeVisao);
  return (
    <>
      {onAjustarToque && (
        <>
          <label className="ar-check"><input type="checkbox" checked={v} onChange={(x) => { setV(x.target.checked); definirPref("vibracao", x.target.checked); vibrador.ligar(x.target.checked); }} /> Vibração em acerto, abate e dano</label>
          <button type="button" className="ar-btn" onClick={onAjustarToque}><span>Ajustar botões de toque</span></button>
        </>
      )}
      <label>Campo de visão <b>{fov > 0 ? `+${fov}` : fov}°</b><input type="range" min={FOV_LIMITES.min} max={FOV_LIMITES.max} step="1" value={fov} onChange={(x) => { const n = Number(x.target.value); setFov(n); definirPref("campoDeVisao", n); }} /></label>
      <label className="ar-check"><input type="checkbox" checked={inv} onChange={(x) => { setInv(x.target.checked); definirPref("invertirY", x.target.checked); }} /> Inverter o eixo vertical da mira</label>
      <label className="ar-check"><input type="checkbox" checked={e} onChange={(x) => { setE(x.target.checked); definirPref("efeitosCamera", x.target.checked); }} /> Efeitos de câmera (tremor, campo de visão e poeira)</label>
    </>
  );
}

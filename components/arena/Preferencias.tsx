"use client";

import { useState } from "react";
import { definirPref, prefs } from "@/lib/arena/prefs";
import { vibrador } from "@/lib/arena/vibrar";

/** Opções que o jogador liga e desliga, iguais no menu de pausa e no Esc online. `onAjustarToque` só existe no celular. */
export function Preferencias({ onAjustarToque }: { onAjustarToque?: () => void }) {
  const [v, setV] = useState(prefs.vibracao), [e, setE] = useState(prefs.efeitosCamera);
  return (
    <>
      {onAjustarToque && (
        <>
          <label className="ar-check"><input type="checkbox" checked={v} onChange={(x) => { setV(x.target.checked); definirPref("vibracao", x.target.checked); vibrador.ligar(x.target.checked); }} /> Vibração em acerto, abate e dano</label>
          <button type="button" className="ar-btn" onClick={onAjustarToque}><span>Ajustar botões de toque</span></button>
        </>
      )}
      <label className="ar-check"><input type="checkbox" checked={e} onChange={(x) => { setE(x.target.checked); definirPref("efeitosCamera", x.target.checked); }} /> Efeitos de câmera (tremor, campo de visão e poeira)</label>
    </>
  );
}

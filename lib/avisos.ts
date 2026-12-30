/** Sons curtos de aviso do social (sem arquivo de áudio): cada tipo tem uma melodia própria para dar para reconhecer sem olhar. */
export type TipoAviso = "convite" | "pedido" | "enviado" | "ok" | "erro";

const NOTAS: Record<TipoAviso, { f: number[]; gap: number; vol: number }> = {
  convite: { f: [660, 880, 1100], gap: 0.12, vol: 0.2 },   // sobe: alguém chamou você para uma sala
  pedido: { f: [520, 780], gap: 0.16, vol: 0.18 },          // dois toques: pedido de amizade
  enviado: { f: [880, 1320], gap: 0.07, vol: 0.1 },         // tique suave: o seu convite/pedido saiu
  ok: { f: [740, 988], gap: 0.09, vol: 0.12 },
  erro: { f: [300, 220], gap: 0.12, vol: 0.14 },
};

export function somAviso(tipo: TipoAviso) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new Ctx();
    const n = NOTAS[tipo];
    n.f.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = tipo === "erro" ? "triangle" : "sine"; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      const t = ac.currentTime + i * n.gap;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(n.vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      o.start(t); o.stop(t + 0.28);
    });
    setTimeout(() => void ac.close(), 900);
    if (tipo === "convite" || tipo === "pedido") navigator.vibrate?.([80, 60, 80]);
  } catch { /* sem áudio: segue sem som */ }
}

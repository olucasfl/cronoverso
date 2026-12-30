/**
 * Mantém a tela acesa durante a partida (Wake Lock). A trava cai sozinha quando a aba some, então é pedida de novo ao voltar.
 * Falhar (bateria baixa, aparelho sem suporte, permissão negada) nunca atrapalha o jogo.
 */
export interface Sentinela { release(): Promise<void>; addEventListener?(t: "release", f: () => void): void }
export interface NavTela { wakeLock?: { request(t: "screen"): Promise<Sentinela> } }
export interface DocTela { visibilityState: string; addEventListener(t: "visibilitychange", f: () => void): void; removeEventListener(t: "visibilitychange", f: () => void): void }

/** Devolve a função que solta a trava e para de reagir à aba. */
export function manterTelaLigada(nav: NavTela | undefined, doc: DocTela | undefined): () => void {
  if (!nav?.wakeLock || !doc) return () => undefined;
  let atual: Sentinela | null = null, parou = false, pedindo = false;
  const pedir = async () => {
    if (parou || pedindo || atual || doc.visibilityState !== "visible") return;
    pedindo = true;
    try {
      const s = await nav.wakeLock!.request("screen");
      if (parou) { await s.release().catch(() => undefined); return; }
      atual = s;
      s.addEventListener?.("release", () => { if (atual === s) atual = null; });
    } catch { /* bateria baixa, sem permissão ou sem suporte: segue sem a trava */ } finally { pedindo = false; }
  };
  const aoMudar = () => { void pedir(); };
  doc.addEventListener("visibilitychange", aoMudar);
  void pedir();
  return () => {
    parou = true;
    doc.removeEventListener("visibilitychange", aoMudar);
    const s = atual; atual = null;
    void s?.release().catch(() => undefined);
  };
}

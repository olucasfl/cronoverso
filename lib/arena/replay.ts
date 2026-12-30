/**
 * "Como você morreu": gravação dos últimos segundos da partida, vista de cima.
 * Lógica pura (sem "@/", sem DOM): o Game alimenta o gravador a cada quadro e, quando o jogador cai, congela os últimos segundos.
 * Não é uma câmera em 3D: é uma planta com posições, vida e golpes recebidos, o que basta para ver de onde veio o dano.
 */
export interface Corpo { id: string; hero: string; team: string; x: number; z: number; hp: number; maxHp: number; alive: boolean }
export interface Quadro { t: number; corpos: Corpo[] }
/** Dano recebido pelo jogador. `de` é quem causou (null quando não dá para saber, como numa partida online de convidado). */
export interface Golpe { t: number; de: string | null; dano: number }

export interface Repeticao {
  /** Intervalo gravado (tempo do mundo, em segundos). */
  de: number; ate: number;
  quadros: Quadro[]; golpes: Golpe[];
  meuId: string; nomes: Record<string, string>;
  /** Quem deu o golpe final, se for conhecido. */
  matador: string | null;
}

export class Gravador {
  private quadros: Quadro[] = [];
  private golpes: Golpe[] = [];
  private ultimo = -Infinity;
  readonly janela: number; readonly passo: number;
  constructor(janela = 7, passo = 0.1) { this.janela = janela; this.passo = passo; }

  /** Chamado a cada quadro. Só guarda um quadro a cada `passo` segundos; os golpes entram sempre. */
  amostrar(t: number, corpos: Corpo[], golpes?: Golpe[]) {
    if (!Number.isFinite(t)) return;
    if (t < this.ultimo) this.limpar(); // o relógio voltou (nova partida ou round): a gravação anterior não vale mais
    if (golpes) for (const g of golpes) if (Number.isFinite(g.t) && g.dano > 0) this.golpes.push(g);
    if (t - this.ultimo >= this.passo - 1e-6) {
      this.ultimo = t;
      this.quadros.push({ t, corpos: corpos.map((c) => ({ ...c })) });
    }
    const corte = t - this.janela;
    while (this.quadros.length > 2 && this.quadros[0].t < corte) this.quadros.shift();
    while (this.golpes.length && this.golpes[0].t < corte) this.golpes.shift();
  }

  limpar() { this.quadros = []; this.golpes = []; this.ultimo = -Infinity; }

  /** Congela o que há de gravado. Devolve null se não houver nada utilizável. */
  congelar(meuId: string, nomes: Record<string, string>, matador: string | null = null): Repeticao | null {
    if (this.quadros.length < 2) return null;
    const q = this.quadros.map((f) => ({ t: f.t, corpos: f.corpos.map((c) => ({ ...c })) }));
    return { de: q[0].t, ate: q[q.length - 1].t, quadros: q, golpes: this.golpes.map((g) => ({ ...g })), meuId, nomes: { ...nomes }, matador };
  }
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Quadro interpolado no instante t (preso ao intervalo gravado). Quem só existe num dos dois quadros fica parado. */
export function quadroEm(r: Repeticao, t: number): Quadro {
  const qs = r.quadros;
  const tt = Math.min(r.ate, Math.max(r.de, t));
  let i = 0;
  while (i < qs.length - 2 && qs[i + 1].t <= tt) i++;
  const a = qs[i], b = qs[Math.min(qs.length - 1, i + 1)];
  const k = b.t > a.t ? Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t))) : 0;
  const porId = new Map(b.corpos.map((c) => [c.id, c]));
  return {
    t: tt,
    corpos: a.corpos.map((c) => {
      const n = porId.get(c.id);
      return n ? { ...c, x: lerp(c.x, n.x, k), z: lerp(c.z, n.z, k), hp: lerp(c.hp, n.hp, k), alive: k < 0.5 ? c.alive : n.alive } : { ...c };
    }),
  };
}

/** Retângulo que enquadra todo mundo, com folga e tamanho mínimo, para a vista de cima não ficar longe demais. */
export function enquadramento(r: Repeticao, minimo = 24, folga = 4): { cx: number; cz: number; metade: number } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of r.quadros) for (const c of q.corpos) {
    if (c.id !== r.meuId && !c.alive) continue;
    // só entra quem estava perto do jogador em algum momento: um inimigo do outro lado do mapa não deve afastar a câmera
    const eu = q.corpos.find((o) => o.id === r.meuId);
    if (eu && c.id !== r.meuId && Math.hypot(c.x - eu.x, c.z - eu.z) > 45) continue;
    x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z);
  }
  if (!Number.isFinite(x0)) return { cx: 0, cz: 0, metade: minimo / 2 };
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, metade: Math.max(minimo / 2, Math.max(x1 - x0, z1 - z0) / 2 + folga) };
}

export interface ResumoMorte {
  danoTotal: number; golpes: number;
  /** Segundos entre o começo da sequência de dano que matou e a morte. */
  segundos: number;
  principal: { id: string; nome: string; pct: number } | null;
  /** Quantos atacantes diferentes participaram. */
  atacantes: number;
  texto: string;
}

/** Quanto tempo sem dano separa duas "lutas" diferentes. */
const PAUSA_ENTRE_LUTAS = 2;

export function resumoDaMorte(r: Repeticao): ResumoMorte {
  const gs = [...r.golpes].sort((a, b) => a.t - b.t);
  if (!gs.length) return { danoTotal: 0, golpes: 0, segundos: 0, principal: null, atacantes: 0, texto: "Sem registro de dano nos últimos segundos (queda, zona ou dano que não foi possível atribuir)." };
  // só conta a sequência final: golpes sem pausa longa até a morte
  let ini = gs.length - 1;
  while (ini > 0 && gs[ini].t - gs[ini - 1].t <= PAUSA_ENTRE_LUTAS) ini--;
  const luta = gs.slice(ini);
  const porQuem = new Map<string, number>();
  let total = 0;
  for (const g of luta) { total += g.dano; const k = g.de ?? "?"; porQuem.set(k, (porQuem.get(k) ?? 0) + g.dano); }
  const sorted = [...porQuem.entries()].sort((a, b) => b[1] - a[1]);
  const [idTop, danoTop] = sorted[0];
  const conhecido = idTop !== "?";
  const principal = conhecido ? { id: idTop, nome: r.nomes[idTop] ?? idTop, pct: Math.round((danoTop / total) * 100) } : null;
  const segundos = Math.max(0, Math.round((r.ate - luta[0].t) * 10) / 10);
  const atacantes = [...porQuem.keys()].filter((k) => k !== "?").length;
  const partes = [`Você levou ${Math.round(total)} de dano em ${segundos.toFixed(1).replace(".", ",")} s`];
  if (principal) partes.push(atacantes > 1 ? `${principal.pct}% de ${principal.nome}, com ${atacantes} atacando` : `tudo de ${principal.nome}`);
  return { danoTotal: Math.round(total), golpes: luta.length, segundos, principal, atacantes, texto: partes.join(": ") + "." };
}

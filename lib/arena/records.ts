export interface HordeRecord { bestWave: number; bestKills: number }
export const HORDE_KEY = "cronoverso:arena:horda:v1";

type ReadStore = Pick<Storage, "getItem">;
type WriteStore = Pick<Storage, "setItem">;

export function loadRecord(store?: ReadStore): HordeRecord {
  try {
    const s = store ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    const raw = JSON.parse(s?.getItem(HORDE_KEY) ?? "{}") as Partial<HordeRecord>;
    return { bestWave: Math.max(0, Math.floor(Number(raw.bestWave) || 0)), bestKills: Math.max(0, Math.floor(Number(raw.bestKills) || 0)) };
  } catch {
    return { bestWave: 0, bestKills: 0 };
  }
}

/** Compara a partida com o recorde: devolve o novo recorde e o que foi batido. Não grava nada. */
export function nextRecord(prev: HordeRecord, wave: number, kills: number) {
  const newWave = wave > prev.bestWave, newKills = kills > prev.bestKills;
  return { record: { bestWave: Math.max(prev.bestWave, wave), bestKills: Math.max(prev.bestKills, kills) }, newWave, newKills };
}

export function saveRecord(r: HordeRecord, store?: WriteStore) {
  try { (store ?? (typeof localStorage !== "undefined" ? localStorage : undefined))?.setItem(HORDE_KEY, JSON.stringify(r)); } catch { /* modo privado */ }
}

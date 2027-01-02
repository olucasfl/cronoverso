import { STORAGE_KEY } from "./core/constants.ts";
import type { Difficulty, GameModeId, HeroId } from "./core/types.ts";

export interface ArenaPrefs { hero: HeroId; mode: GameModeId; difficulty: Difficulty }

export const DEFAULT_PREFS: ArenaPrefs = { hero: "armadura", mode: "treino", difficulty: "medio" };

const HEROES: HeroId[] = ["armadura", "tecelao", "bastiao", "estrondo", "colosso", "optimus"];
const MODES: GameModeId[] = ["treino", "duelo", "arena2v2", "dominacao", "caos", "horda"];
const DIFFS: Difficulty[] = ["facil", "medio", "dificil"];

export function loadPrefs(): ArenaPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<ArenaPrefs>;
    return {
      hero: HEROES.includes(raw.hero as HeroId) ? (raw.hero as HeroId) : DEFAULT_PREFS.hero,
      mode: MODES.includes(raw.mode as GameModeId) ? (raw.mode as GameModeId) : DEFAULT_PREFS.mode,
      difficulty: DIFFS.includes(raw.difficulty as Difficulty) ? (raw.difficulty as Difficulty) : DEFAULT_PREFS.difficulty,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(p: ArenaPrefs) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch { /* modo privado: segue sem salvar */ }
}

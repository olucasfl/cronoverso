/**
 * Gestos (danças) da roda: ficam no `clips.json` (tools/anims/podio.mjs) e valem para todos os heróis.
 * Puro (sem three nem DOM) para ter teste. A roda tem 8 vagas; as vazias esperam os próximos gestos.
 */
export interface Emote { id: string; nome: string; clip: string; /** Duração do clipe (s), para a tela saber quando acabou. */ dur: number }

export const EMOTES: readonly Emote[] = [
  { id: "soul", nome: "Soul Spin", clip: "emote_soul", dur: 8.8 },
  { id: "twist", nome: "Twist", clip: "emote_twist", dur: 9.4 },
  { id: "hiphop", nome: "Hip Hop", clip: "emote_hiphop", dur: 15.2 },
];
export const VAGAS = 8;
/** No lobby o gesto viaja pelo mesmo canal dos gestos de toque: índices 0..5 são os do herói, 100+ são danças. */
export const EMOTE_LOBBY_BASE = 100;

export const emoteDe = (i: unknown): Emote | null => (typeof i === "number" && Number.isInteger(i) ? EMOTES[i] ?? null : null);

/**
 * Qual vaga está sob o cursor? `dx`/`dy` em pixels desde o centro da roda (y para baixo). A vaga 0 fica em cima e as demais
 * seguem no sentido horário. Dentro do miolo (`zonaMorta`) ou fora da roda (`raioMax`) não escolhe nada (-1).
 */
export function vagaPorPonto(dx: number, dy: number, zonaMorta = 36, raioMax = Infinity): number {
  const r = Math.hypot(dx, dy);
  if (r < zonaMorta || r > raioMax) return -1;
  const ang = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2); // 0 = cima, cresce no sentido horário
  return Math.floor((ang + Math.PI / VAGAS) / ((Math.PI * 2) / VAGAS)) % VAGAS;
}

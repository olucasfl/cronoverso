/**
 * Ritmo das animações de "vida" de um herói parado (lobby, tela de heróis e partida).
 * Regra do Lucas: parado, o herói só respira; gesto de verdade (voar, pose, golpe) só de vez em quando.
 * Puro, para ter teste: os dois sistemas (LobbyActor e LocoBrain) leem daqui.
 */
export const IDLE_POLICY = {
  /** Lobby/heróis: segundos entre gestos espontâneos (mínimo e variação). */
  lobbyGestoMin: 35, lobbyGestoVar: 30,
  /** Lobby/heróis: primeira espera antes do primeiro gesto (mínimo e variação). */
  lobbyPrimeiroMin: 30, lobbyPrimeiroVar: 25,
  /** Lobby/heróis: troca entre as duas posturas de espera. */
  lobbyPosturaMin: 50, lobbyPosturaVar: 40,
  /** Partida: segundos parado e calmo antes do gesto de descanso (mínimo e variação). */
  partidaGestoMin: 45, partidaGestoVar: 35,
} as const;

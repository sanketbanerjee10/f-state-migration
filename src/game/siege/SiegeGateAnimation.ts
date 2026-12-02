export interface SiegeGateAnimationState {
  readonly openProgress: number;
  readonly recoil: number;
  readonly ambientPulse: number;
}

const GATE_OPEN_DURATION_SECONDS = 0.62;
const GATE_RECOIL_DURATION_SECONDS = 0.38;
const GATE_AMBIENT_PERIOD_SECONDS = 2.4;

export function getSiegeGateAnimationState(
  elapsedSeconds: number,
  openedAtSeconds: number | null,
  reducedMotion: boolean,
  pulseOffset = 0,
): SiegeGateAnimationState {
  const timeSinceOpened = openedAtSeconds === null
    ? null
    : Math.max(0, elapsedSeconds - openedAtSeconds);
  const openLinearProgress = timeSinceOpened === null
    ? 0
    : Math.min(1, timeSinceOpened / GATE_OPEN_DURATION_SECONDS);
  const recoilLinearProgress = timeSinceOpened === null
    ? 1
    : Math.min(1, timeSinceOpened / GATE_RECOIL_DURATION_SECONDS);

  return {
    openProgress: reducedMotion
      ? (openedAtSeconds === null ? 0 : 1)
      : 1 - (1 - openLinearProgress) ** 3,
    recoil: reducedMotion || timeSinceOpened === null || recoilLinearProgress === 1
      ? 0
      : Math.sin(Math.PI * recoilLinearProgress) * (1 - recoilLinearProgress),
    ambientPulse: reducedMotion
      ? 0
      : (
          Math.sin(
            ((elapsedSeconds + pulseOffset) / GATE_AMBIENT_PERIOD_SECONDS) *
            Math.PI * 2,
          ) + 1
        ) / 2,
  };
}

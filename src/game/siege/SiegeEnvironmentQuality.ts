import type { SiegeEnvironmentTier } from './SiegeEnvironmentTiers';

const TIER_ORDER: readonly SiegeEnvironmentTier[] = ['low', 'medium', 'high'];
const IGNORE_INITIAL_MS = 3000;
const WINDOW_MS = 2000;
const DOWNGRADE_WINDOWS = 2;
const UPGRADE_GOOD_MS = 20_000;
const JITTER_TOLERANCE_MS = 1.5;

export class SiegeEnvironmentQuality {
  private readonly manualTier: SiegeEnvironmentTier | null;
  private tier: SiegeEnvironmentTier;
  private startedAt: number | null = null;
  private windowStartedAt: number | null = null;
  private readonly windowFrameTimes: number[] = [];
  private badWindows = 0;
  private goodSince: number | null = null;
  private upgradeTier: SiegeEnvironmentTier | null = null;

  constructor(initialTier: SiegeEnvironmentTier, manualTier: SiegeEnvironmentTier | null) {
    this.tier = initialTier;
    this.manualTier = manualTier;
  }

  get currentTier(): SiegeEnvironmentTier {
    return this.tier;
  }

  get isManual(): boolean {
    return this.manualTier !== null;
  }

  resetWindow(): void {
    this.windowStartedAt = null;
    this.windowFrameTimes.length = 0;
  }

  recordFrame(frameMs: number, now: number): SiegeEnvironmentTier {
    if (typeof document !== 'undefined' && document.hidden) {
      this.startedAt = now;
      this.goodSince = null;
      this.resetWindow();
      return this.tier;
    }
    if (this.manualTier || !Number.isFinite(frameMs) || frameMs < 0 ||
        !Number.isFinite(now)) {
      return this.tier;
    }
    if (frameMs >= 100) {
      const lowerTier = this.getAdjacentTier(this.tier, -1);
      if (lowerTier) {
        this.tier = lowerTier;
        this.startedAt = now;
        this.goodSince = null;
        this.badWindows = 0;
        this.upgradeTier = null;
        this.resetWindow();
        return this.tier;
      }
    }

    this.startedAt ??= now;
    if (now - this.startedAt < IGNORE_INITIAL_MS) return this.tier;
    this.windowStartedAt ??= now;
    this.windowFrameTimes.push(frameMs);
    if (now - this.windowStartedAt < WINDOW_MS) return this.tier;

    const sorted = [...this.windowFrameTimes].sort((a, b) => a - b);
    const percentile95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
    this.windowStartedAt = now;
    this.windowFrameTimes.length = 0;
    const targetMs = this.tier === 'low' ? 33.3 : 16.7;
    const isSlow = percentile95 > targetMs + JITTER_TOLERANCE_MS;

    if (this.upgradeTier) {
      if (isSlow) {
        this.tier = this.getAdjacentTier(this.upgradeTier, -1) ?? this.tier;
        this.upgradeTier = null;
        this.goodSince = null;
        this.badWindows = 0;
        return this.tier;
      }
      this.upgradeTier = null;
      this.goodSince = now;
      return this.tier;
    }

    if (isSlow) {
      this.goodSince = null;
      this.badWindows += 1;
      if (this.badWindows >= DOWNGRADE_WINDOWS) {
        this.tier = this.getAdjacentTier(this.tier, -1) ?? this.tier;
        this.badWindows = 0;
      }
      return this.tier;
    }

    this.badWindows = 0;
    this.goodSince ??= now;
    if (now - this.goodSince >= UPGRADE_GOOD_MS) {
      const higherTier = this.getAdjacentTier(this.tier, 1);
      if (higherTier) {
        this.tier = higherTier;
        this.upgradeTier = higherTier;
        this.goodSince = null;
      }
    }
    return this.tier;
  }

  private getAdjacentTier(
    tier: SiegeEnvironmentTier,
    direction: -1 | 1,
  ): SiegeEnvironmentTier | null {
    const index = TIER_ORDER.indexOf(tier) + direction;
    return TIER_ORDER[index] ?? null;
  }
}

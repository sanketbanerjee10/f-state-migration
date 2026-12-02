import {
  GAME_VIEWPORT,
  GAME_SCORING_CONFIG,
  PLAYER_CONFIG,
  DEV_WAVE_ENEMY_BUDGET,
  GAME_PROGRESSION_CONFIG,
  STANDARD_ATTRIBUTE_DEFINITIONS,
  WAVE_DIFFICULTY_CONFIG,
  ZOMBIE_BASE_STATS,
} from './GameConfig';
import { findCirclePositionInArena, moveCircleInArena } from './ArenaGeometry';
import { GAME_VISUAL_CONFIG } from '../rendering/VisualConfig';
import {
  ARENA_INTERACTION_CONFIG,
  createArenaLayoutForWave,
  createArenaLayoutForLevel,
  createArenaObstacleEntities,
  getArenaCollisionObstacles,
  getArenaLayoutPool,
  getArenaTheme,
  createMilitaryOutpostObjects,
  type ArenaObstacleEntity,
  type ArenaThemeId,
  type ExplosiveBarrelEntity,
  type MilitaryOutpostEntity,
  createIndustrialGasCylinders,
  type IndustrialGasCylinderEntity,
  type OilFirePatchEntity,
} from '../arena/ArenaSystem';
import {
  createArenaLayoutForMapSize,
  type ArenaMapSize,
} from '../arena/ExpandedArenaSystem';
import {
  cloneContaminatedArenaEntity,
  createContaminatedArenaObjects,
  type ContaminatedArenaEntity,
} from '../arena/ContaminatedArenaSystem';
import { getWaveDifficulty } from '../waves/WaveDifficulty';
import type { BossType } from '../bosses/BossSystem';
import type {
  CurrencyAccounting,
  RareUpgradeId,
  RunProgressionState,
  StandardAttributeId,
} from '../upgrades/ProgressionSystem';
import {
  createRunProgressionState,
  getNormalAttributeCost,
  getNormalAttributeValue,
} from '../upgrades/ProgressionSystem';
import {
  getWaveModifierForWave,
  type WaveModifierId,
} from '../modifiers/WaveModifiers';

export type GameMode = 'standard' | 'survival' | 'dev' | 'level';

export function normalizeGameMode(mode: GameMode | string | null | undefined): GameMode {
  if (mode === 'survival') return 'standard';
  if (mode === 'level') return 'level';
  if (mode === 'dev') return 'dev';
  return 'standard';
}

export function isLevelMode(mode: GameMode | string | null | undefined): boolean {
  return normalizeGameMode(mode) === 'level';
}

export function isLeaderboardEligibleGameMode(
  mode: GameMode | string | null | undefined,
): boolean {
  const normalized = normalizeGameMode(mode);
  return normalized === 'standard';
}
export type ZombieType =
  | 'walker'
  | 'runner'
  | 'brute'
  | 'spitter'
  | 'swarm'
  | 'armoured'
  | 'screamer'
  | 'bloater'
  | 'splitter';

export type ZombieEliteModifier =
  | 'fast'
  | 'shielded'
  | 'regenerating'
  | 'explosive'
  | 'none';

export type ZombieVisualAction =
  | 'scream'
  | 'summon'
  | 'spit'
  | 'dash'
  | 'dodge'
  | 'recover'
  | 'swell'
  | 'brace'
  | 'charge'
  | 'stun'
  | 'fan'
  | 'pool';

export type ProjectileOwner = 'player' | 'enemy' | 'turret';
export type OrbRarity = 'common' | 'uncommon' | 'rare' | 'special';
export type GameItemType =
  | 'health'
  | 'damage'
  | 'rapidFire'
  | 'shield'
  | 'bomb'
  | 'magnet'
  | 'turret'
  | 'cursed'
  | 'rareGold';
export type GamePhase = 'combat' | 'intermission' | 'upgrade' | 'gameOver' | 'levelComplete';
export type RunStatAttribute =
  | 'damage'
  | 'shotsPerSecond'
  | 'maxHealth'
  | 'movementSpeed';

export const PLAYER_STARTING_MAX_HEALTH = PLAYER_CONFIG.startingHealth;

export interface ActiveTemporaryEffect {
  readonly type:
    | 'damage'
    | 'rapidFire'
    | 'shield'
    | 'magnet'
    | 'cursed';
  readonly durationSeconds: number;
  remainingSeconds: number;
  remainingShield?: number;
}

export interface SupportTurretEntity {
  readonly id: number;
  x: number;
  y: number;
  aimAngle?: number;
  readonly durationSeconds: number;
  remainingSeconds: number;
  attackCooldownSeconds: number;
}

export interface RunStatistics {
  highestWaveReached: number;
  highestWaveCleared: number;
  zombiesKilled: number;
  walkerKills: number;
  runnerKills: number;
  bruteKills: number;
  spitterKills: number;
  swarmKills: number;
  armouredKills: number;
  screamerKills: number;
  bloaterKills: number;
  splitterKills: number;
  eliteKills?: number;
  bossKills?: number;
  bossUpgradeOpportunities?: number;
  totalDamageDealt: number;
  totalDamageReceived: number;
  survivalSeconds: number;
  highestDamage: number;
  highestShotsPerSecond: number;
  orbsCollected: number;
  upgradesSelected: number;
  upgradePoints: number;
  standardCurrency?: CurrencyAccounting;
  rareCurrency?: CurrencyAccounting;
  standardAttributeLevels?: Record<StandardAttributeId, number>;
  standardAttributeCosts?: Record<StandardAttributeId, number[]>;
  rareUpgradeLevels?: Record<RareUpgradeId, number>;
  rareUpgradeCosts?: Record<RareUpgradeId, number[]>;
  rareUpgradeUnlocked?: Record<RareUpgradeId, boolean>;
  statAllocations: Record<RunStatAttribute, number>;
}

export interface WaveProgressionState {
  currentWave: number;
  activeModifier: WaveModifierId | null;
  phase: GamePhase;
  enemyBudget: number;
  enemiesSpawned: number;
  spawnCooldownSeconds: number;
  requiredBossesRemaining: number;
  lastSpawnCandidateIndex: number;
  bossType?: BossType;
  bossName?: string;
  bossEncounterId?: string;
  bossIntroSeconds: number;
  bossIntroDurationSeconds: number;
  bossSpawned: boolean;
  bossSummonsSpawned: number;
  bossSummonCooldownSeconds: number;
  bossUpgradeOpportunity: boolean;
  announcement: string;
  announcementSeconds: number;
  arenaTransitionRemainingSeconds: number;
  transitionCountdownSeconds: number;
  pendingWaveNumber: number;
  lastArenaLayoutId?: string;
}

export interface ArenaTransitionSource {
  readonly obstacles: readonly Readonly<ArenaObstacleEntity>[];
  readonly barrels: readonly Readonly<ExplosiveBarrelEntity>[];
  readonly gasCylinders?: readonly Readonly<IndustrialGasCylinderEntity>[];
  readonly oilFirePatches?: readonly Readonly<OilFirePatchEntity>[];
  readonly contaminatedObjects?: readonly ContaminatedArenaEntity[];
  readonly militaryObjects?: readonly Readonly<MilitaryOutpostEntity>[];
  readonly theme: ArenaThemeId;
  readonly elapsedSeconds?: number;
}

export interface RunStatOption {
  readonly attribute: RunStatAttribute;
  readonly label: string;
  readonly description: string;
  readonly currentValue: number;
  readonly newValue: number;
  readonly nextLevelEffect: string;
  readonly cost: number;
  readonly canIncrease: boolean;
  readonly unit: string;
}

export interface PlayerEntity {
  x: number;
  y: number;
  readonly radius: number;
  health: number;
  maxHealth: number;
  aimAngle: number;
  movementFactor: number;
  damage: number;
  shotsPerSecond: number;
  movementSpeed: number;
  hitFlashSeconds: number;
  damageCooldownSeconds: number;
  fireCooldownSeconds: number;
  shotsFired: number;
  muzzleFlashSeconds: number;
  shieldStrength: number;
  spitterPoisonRemainingSeconds: number;
  spitterPoisonTickSeconds: number;
  spitterPoisonDamage: number;
  industrialBurnRemainingSeconds: number;
  industrialBurnTickSeconds: number;
  militaryHazardCooldownSeconds: number;
  spawnProtectionSeconds: number;
  alive: boolean;
}

export interface ZombieEntity {
  readonly id: number;
  readonly type: ZombieType;
  x: number;
  y: number;
  radius: number;
  health: number;
  maxHealth: number;
  readonly movementSpeed: number;
  readonly contactDamage: number;
  facingAngle: number;
  hitFlashSeconds: number;
  hitDirectionAngle?: number;
  attackCooldownSeconds: number;
  visualAction?: ZombieVisualAction;
  visualActionDurationSeconds?: number;
  visualActionRemainingSeconds?: number;
  runnerDashCycleSeconds?: number;
  swarmDodgeRemainingSeconds?: number;
  swarmDodgeDirectionX?: number;
  swarmDodgeDirectionY?: number;
  swarmDodgeCooldownSeconds?: number;
  swarmLastDodgedProjectileId?: number;
  swarmRecoveryRemainingSeconds?: number;
  specialCooldownSeconds?: number;
  attackWindupSeconds?: number;
  movementSpeedMultiplier?: number;
  contactDamageMultiplier?: number;
  buffedUntil?: number;
  eliteModifier?: ZombieEliteModifier;
  spawnDepth?: number;
  isElite?: boolean;
  eliteShieldHealth?: number;
  eliteMaxShieldHealth?: number;
  eliteExplosionSeconds?: number;
  eliteExplosionDurationSeconds?: number;
  industrialHazardCooldownSeconds?: number;
  militaryHazardCooldownSeconds?: number;
  targetMilitaryTurretId?: string;
  militaryTurretTargetChecked?: boolean;
  industrialBurnRemainingSeconds?: number;
  industrialBurnTickSeconds?: number;
  eliteRarePointEligible?: boolean;
  mutagenSpawnBuff?: boolean;
  mutagenTemporaryBuffUntil?: number;
  targetMutagenSpillId?: string;
  isBoss?: boolean;
  bossType?: BossType;
  bossAttackCooldownSeconds?: number;
  bossAttackPatternIndex?: number;
  bossPhase?: 'pursuit' | 'windup' | 'charge' | 'stunned' | 'recovery';
  bossPhaseSeconds?: number;
  bossChargeAngle?: number;
  bossShielded?: boolean;
  bossSummonedBy?: number;
  screamerSummonedBy?: number;
  bossSummonsSpawned?: number;
  bossSummonCooldownSeconds?: number;
  bossAcidPoolTargetX?: number;
  bossAcidPoolTargetY?: number;
  bossAcidPoolWindupSeconds?: number;
  bossRewardIssued?: boolean;
}

export function triggerZombieVisualAction(
  zombie: ZombieEntity,
  action: ZombieVisualAction,
  durationSeconds: number,
): void {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new RangeError('Zombie visual action duration must be positive.');
  }
  zombie.visualAction = action;
  zombie.visualActionDurationSeconds = durationSeconds;
  zombie.visualActionRemainingSeconds = durationSeconds;
}

export function advanceZombieVisualAction(zombie: ZombieEntity, deltaSeconds: number): void {
  const remaining = zombie.visualActionRemainingSeconds;
  if (remaining === undefined) return;
  const next = Math.max(0, remaining - deltaSeconds);
  zombie.visualActionRemainingSeconds = next;
  if (next === 0) {
    zombie.visualAction = undefined;
    zombie.visualActionDurationSeconds = undefined;
    zombie.visualActionRemainingSeconds = undefined;
  }
}

export interface ProjectileEntity {
  readonly id: number;
  x: number;
  y: number;
  readonly directionX: number;
  readonly directionY: number;
  readonly radius: number;
  readonly damage: number;
  readonly speed: number;
  remainingSeconds: number;
  owner?: ProjectileOwner;
  kind?: 'standard' | 'heavy' | 'critical' | 'spitter' | 'acid' | 'turret';
  remainingPierces?: number;
  hitZombieIds?: number[];
  explosiveChance?: number;
}

export interface HazardEntity {
  readonly id: number;
  x: number;
  y: number;
  readonly radius: number;
  readonly damage: number;
  readonly durationSeconds: number;
  remainingSeconds: number;
  readonly kind: 'acid' | 'pulse' | 'bloater';
}

export interface ImpactEffectEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly durationSeconds: number;
  readonly kind: 'hit' | 'death' | 'bomb' | 'orbExpiry' | 'spawn' | 'playerDamage' | 'telegraph' | 'acid';
  readonly color?: string;
  readonly radius?: number;
  remainingSeconds: number;
  readonly critical: boolean;
  readonly shieldAbsorbed: boolean;
}

export interface DamageNumberEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly amount: number;
  readonly durationSeconds: number;
  remainingSeconds: number;
}

export interface CollectionEffectEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly durationSeconds: number;
  remainingSeconds: number;
}

export interface ItemOrbEntity {
  readonly id: number;
  readonly type: GameItemType;
  readonly rarity?: OrbRarity;
  x: number;
  y: number;
  readonly radius: number;
  readonly durationSeconds: number;
  remainingSeconds: number;
}

export interface GameState {
  gameMode: GameMode;
  campaignLevelId: number | null;
  levelCompletionRewardEligible: boolean;
  arenaWidth: number;
  arenaHeight: number;
  arenaMapSize: ArenaMapSize;
  elapsedSeconds: number;
  player: PlayerEntity;
  zombies: ZombieEntity[];
  projectiles: ProjectileEntity[];
  items: ItemOrbEntity[];
  hazards: HazardEntity[];
  arenaObstacles: ArenaObstacleEntity[];
  militaryObjects: MilitaryOutpostEntity[];
  barrels: ExplosiveBarrelEntity[];
  gasCylinders: IndustrialGasCylinderEntity[];
  oilFirePatches: OilFirePatchEntity[];
  contaminatedObjects: ContaminatedArenaEntity[];
  arenaTheme: ArenaThemeId;
  arenaTransitionFrom?: ArenaTransitionSource;
  impacts: ImpactEffectEntity[];
  damageNumbers: DamageNumberEntity[];
  collectionEffects: CollectionEffectEntity[];
  activeEffects: ActiveTemporaryEffect[];
  supportTurrets: SupportTurretEntity[];
  bombs: number;
  turrets: number;
  wave: WaveProgressionState;
  statistics: RunStatistics;
  progression: RunProgressionState;
  nextEntityId: number;
  zombiesKilled: number;
}

export interface GameStateSnapshot {
  readonly gameMode: GameMode;
  readonly campaignLevelId: number | null;
  readonly arenaWidth: number;
  readonly arenaHeight: number;
  readonly arenaMapSize: ArenaMapSize;
  readonly elapsedSeconds: number;
  readonly player: Readonly<PlayerEntity>;
  readonly zombies: readonly Readonly<ZombieEntity>[];
  readonly projectiles: readonly Readonly<ProjectileEntity>[];
  readonly items: readonly Readonly<ItemOrbEntity>[];
  readonly hazards: readonly Readonly<HazardEntity>[];
  readonly arenaObstacles: readonly Readonly<ArenaObstacleEntity>[];
  readonly militaryObjects: readonly Readonly<MilitaryOutpostEntity>[];
  readonly barrels: readonly Readonly<ExplosiveBarrelEntity>[];
  readonly gasCylinders: readonly Readonly<IndustrialGasCylinderEntity>[];
  readonly oilFirePatches: readonly Readonly<OilFirePatchEntity>[];
  readonly contaminatedObjects: readonly ContaminatedArenaEntity[];
  readonly arenaTheme: ArenaThemeId;
  readonly arenaTransitionFrom?: ArenaTransitionSource;
  readonly impacts: readonly Readonly<ImpactEffectEntity>[];
  readonly damageNumbers: readonly Readonly<DamageNumberEntity>[];
  readonly collectionEffects: readonly Readonly<CollectionEffectEntity>[];
  readonly activeEffects: readonly Readonly<ActiveTemporaryEffect>[];
  readonly supportTurrets: readonly Readonly<SupportTurretEntity>[];
  readonly bombs: number;
  readonly turrets: number;
  readonly wave: Readonly<WaveProgressionState>;
  readonly statistics: Readonly<RunStatistics>;
  readonly progression: RunProgressionState;
  readonly score: number;
  readonly upgradePoints: number;
  readonly statAllocations: Readonly<Record<RunStatAttribute, number>>;
  readonly statOptions: readonly RunStatOption[];
  readonly zombiesKilled: number;
}

const ZOMBIE_RADIUS_KEYS: Record<
  ZombieType,
  keyof typeof GAME_VISUAL_CONFIG.entity
> = {
  walker: 'walkerRadius',
  runner: 'runnerRadius',
  brute: 'bruteRadius',
  spitter: 'spitterRadius',
  swarm: 'swarmRadius',
  armoured: 'armouredRadius',
  screamer: 'screamerRadius',
  bloater: 'bloaterRadius',
  splitter: 'splitterRadius',
};

function assertArenaSize(width: number, height: number): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new RangeError('Arena dimensions must be positive finite numbers.');
  }
}

export function createZombie(
  id: number,
  type: ZombieType,
  x: number,
  y: number,
  waveNumber = 1,
): ZombieEntity {
  const stats = ZOMBIE_BASE_STATS[type];
  const difficulty = getWaveDifficulty(waveNumber);
  const healthMultiplier = difficulty.healthMultiplier;
  return {
    id,
    type,
    x,
    y,
    radius: GAME_VISUAL_CONFIG.entity[ZOMBIE_RADIUS_KEYS[type]],
    health: Math.round(stats.health * healthMultiplier),
    maxHealth: Math.round(stats.health * healthMultiplier),
    movementSpeed:
      stats.movementSpeed *
      WAVE_DIFFICULTY_CONFIG.baseEnemySpeedMultiplier *
      difficulty.speedMultiplier,
    contactDamage: type === 'brute'
      ? stats.contactDamage
      : Math.min(
          WAVE_DIFFICULTY_CONFIG.maximumContactDamage,
          stats.contactDamage + difficulty.contactDamageBonus,
        ),
    facingAngle: 0,
    hitFlashSeconds: 0,
    hitDirectionAngle: 0,
    attackCooldownSeconds: 0,
    ...(type === 'runner' ? { runnerDashCycleSeconds: 0 } : {}),
    ...(type === 'swarm'
      ? {
          swarmDodgeRemainingSeconds: 0,
          swarmDodgeDirectionX: 0,
          swarmDodgeDirectionY: 0,
          swarmDodgeCooldownSeconds: 0,
          swarmRecoveryRemainingSeconds: 0,
        }
      : {}),
    specialCooldownSeconds: 0,
    attackWindupSeconds: 0,
    movementSpeedMultiplier: 1,
    contactDamageMultiplier: 1,
    eliteModifier: 'none',
    spawnDepth: 0,
    isElite: false,
  };
}

export function createGameState(
  width: number = GAME_VIEWPORT.width,
  height: number = GAME_VIEWPORT.height,
  gameMode: GameMode = 'standard',
  campaignLevelId: number | null = null,
  initialStandardPoints = 0,
  levelCompletionRewardEligible = true,
  initialStandardAttributeLevels?: Partial<Record<StandardAttributeId, number>>,
  initialRarePoints = 0,
  arenaMapSize: ArenaMapSize = 'classic',
): GameState {
  assertArenaSize(width, height);
  if (!Number.isSafeInteger(initialStandardPoints) || initialStandardPoints < 0) {
    throw new RangeError('Initial Standard Points must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(initialRarePoints) || initialRarePoints < 0) {
    throw new RangeError('Initial Rare Points must be a non-negative safe integer.');
  }
  const playerRadius = GAME_VISUAL_CONFIG.entity.playerRadius;
  const resolvedArenaMapSize = arenaMapSize;
  const player: PlayerEntity = {
    x: width / 2,
    y: height / 2 + (resolvedArenaMapSize === 'big' ? 60 : 0),
    radius: playerRadius,
    health: PLAYER_STARTING_MAX_HEALTH,
    maxHealth: PLAYER_STARTING_MAX_HEALTH,
    aimAngle: -0.22,
    movementFactor: 0,
    damage: PLAYER_CONFIG.startingDamage,
    shotsPerSecond: PLAYER_CONFIG.startingShotsPerSecond,
    movementSpeed: PLAYER_CONFIG.movementSpeed,
    hitFlashSeconds: 0,
    damageCooldownSeconds: 0,
    fireCooldownSeconds: 0,
    shotsFired: 0,
    muzzleFlashSeconds: 0,
    shieldStrength: 0,
    spitterPoisonRemainingSeconds: 0,
    spitterPoisonTickSeconds: 0,
    spitterPoisonDamage: 0,
    industrialBurnRemainingSeconds: 0,
    industrialBurnTickSeconds: 0,
    militaryHazardCooldownSeconds: 0,
    spawnProtectionSeconds: 0,
    alive: true,
  };
  // TEMPORARY: Remove this override to make Survival start at wave 1 again.
  const initialWave = gameMode === 'level'
    ? campaignLevelId ?? 1
    : gameMode === 'survival'
      ? 10
      : 1;
  const initialSpawnInterval = Math.max(
    GAME_PROGRESSION_CONFIG.minimumSpawnIntervalSeconds,
    GAME_PROGRESSION_CONFIG.baseSpawnIntervalSeconds -
      (initialWave - 1) *
        GAME_PROGRESSION_CONFIG.spawnIntervalDecreasePerWaveSeconds,
  );
  const initialTargetSpawnDuration =
    GAME_PROGRESSION_CONFIG.baseSpawnDurationSeconds +
    (initialWave - 1) *
      GAME_PROGRESSION_CONFIG.additionalSpawnDurationPerWaveSeconds;
  const initialEnemyBudget = gameMode === 'dev'
    ? DEV_WAVE_ENEMY_BUDGET
    : Math.round(
        (Math.ceil(initialTargetSpawnDuration / initialSpawnInterval) + 1) *
          GAME_PROGRESSION_CONFIG.enemyBudgetMultiplier,
      );
  const baseLayout = gameMode === 'level'
    ? createArenaLayoutForLevel(initialWave)
    : createArenaLayoutForWave(initialWave);
  const initialLayout = createArenaLayoutForMapSize(
    baseLayout,
    resolvedArenaMapSize,
  );
  const initialArenaObstacles = createArenaObstacleEntities(
    initialLayout.obstacles,
    initialLayout.theme,
    initialLayout.coreObstacleCount ?? initialLayout.obstacles.length,
  );
  const initialBarrels = initialLayout.barrels.map((barrel, index) => ({
    ...barrel,
    radius: ARENA_INTERACTION_CONFIG.barrelRadius,
    health: ARENA_INTERACTION_CONFIG.barrelHealth,
    maxHealth: ARENA_INTERACTION_CONFIG.barrelHealth,
    id: `${barrel.id}-${index}`,
  }));
  const initialMilitaryObjects = createMilitaryOutpostObjects(
    initialLayout.theme,
    `${initialLayout.id}-${initialWave}`,
    initialLayout,
    resolvedArenaMapSize === 'big' ? { width, height } : undefined,
  );
  const initialContaminatedObjects = createContaminatedArenaObjects(
    initialLayout,
    width,
    height,
  );
  const playerSpawn = findCirclePositionInArena(
    player,
    playerRadius,
    width,
    height,
    getArenaCollisionObstacles(
      initialArenaObstacles,
      initialBarrels,
      initialMilitaryObjects,
    ),
  );
  player.x = playerSpawn.x;
  player.y = playerSpawn.y;
  const progression = createRunProgressionState();
  progression.rare = {
    earned: initialRarePoints,
    available: initialRarePoints,
    spent: 0,
  };
  if (gameMode === 'level') {
    for (const attribute of Object.keys(
      progression.standardAttributeLevels,
    ) as StandardAttributeId[]) {
      const level = initialStandardAttributeLevels?.[attribute] ?? 0;
      if (!Number.isSafeInteger(level) || level < 0) {
        throw new RangeError('Initial attribute levels must be non-negative safe integers.');
      }
      progression.standardAttributeLevels[attribute] = level;
      for (let purchasedLevel = 0; purchasedLevel < level; purchasedLevel += 1) {
        progression.standardAttributeCosts[attribute].push(
          getNormalAttributeCost(attribute, purchasedLevel),
        );
      }
    }
    const spentStatPoints = Object.values(
      progression.standardAttributeCosts,
    ).flat().reduce((total, cost) => total + cost, 0);
    progression.standard = {
      earned: initialStandardPoints + spentStatPoints,
      available: initialStandardPoints,
      spent: spentStatPoints,
    };
    player.damage = getNormalAttributeValue(
      'damage',
      PLAYER_CONFIG.startingDamage,
      progression.standardAttributeLevels.damage,
    );
    player.shotsPerSecond = getNormalAttributeValue(
      'fireRate',
      PLAYER_CONFIG.startingShotsPerSecond,
      progression.standardAttributeLevels.fireRate,
    );
    player.maxHealth = getNormalAttributeValue(
      'maxHealth',
      PLAYER_CONFIG.startingHealth,
      progression.standardAttributeLevels.maxHealth,
    );
    player.health = player.maxHealth;
    player.movementSpeed = getNormalAttributeValue(
      'movementSpeed',
      PLAYER_CONFIG.movementSpeed,
      progression.standardAttributeLevels.movementSpeed,
    );
  }
  return {
    gameMode,
    campaignLevelId: gameMode === 'level' ? initialWave : null,
    levelCompletionRewardEligible,
    arenaWidth: width,
    arenaHeight: height,
    arenaMapSize: resolvedArenaMapSize,
    elapsedSeconds: 0,
    player,
    zombies: [],
    projectiles: [],
    items: [],
    hazards: [],
    arenaObstacles: initialArenaObstacles,
    militaryObjects: initialMilitaryObjects,
    barrels: initialBarrels,
    gasCylinders: createIndustrialGasCylinders(initialLayout, width, height),
    oilFirePatches: [],
    contaminatedObjects: initialContaminatedObjects,
    arenaTheme: initialLayout.theme,
    impacts: [],
    damageNumbers: [],
    collectionEffects: [],
    activeEffects: [],
    supportTurrets: [],
    bombs: 0,
    turrets: 0,
    wave: {
      currentWave: initialWave,
      activeModifier: getWaveModifierForWave(initialWave),
      phase: 'combat',
      enemyBudget: initialEnemyBudget,
      enemiesSpawned: 0,
      spawnCooldownSeconds: 0,
      requiredBossesRemaining: 0,
      lastSpawnCandidateIndex: -1,
      bossIntroSeconds: 0,
      bossIntroDurationSeconds: 0,
      bossSpawned: true,
      bossSummonsSpawned: 0,
      bossSummonCooldownSeconds: 0,
      bossUpgradeOpportunity: false,
      announcement: gameMode === 'level' ? `Level ${initialWave}` : `Wave ${initialWave}`,
      announcementSeconds: 3,
      arenaTransitionRemainingSeconds: 0,
      transitionCountdownSeconds: 0,
      pendingWaveNumber: initialWave,
      lastArenaLayoutId: initialLayout.id,
    },
    statistics: {
      highestWaveReached: initialWave,
      highestWaveCleared: 0,
      zombiesKilled: 0,
      walkerKills: 0,
      runnerKills: 0,
      bruteKills: 0,
      spitterKills: 0,
      swarmKills: 0,
      armouredKills: 0,
      screamerKills: 0,
      bloaterKills: 0,
      splitterKills: 0,
      eliteKills: 0,
      bossKills: 0,
      bossUpgradeOpportunities: 0,
      totalDamageDealt: 0,
      totalDamageReceived: 0,
      survivalSeconds: 0,
      highestDamage: player.damage,
      highestShotsPerSecond: player.shotsPerSecond,
      orbsCollected: 0,
      upgradesSelected: 0,
      upgradePoints: progression.standard.available,
      standardCurrency: { ...progression.standard },
      rareCurrency: { ...progression.rare },
      standardAttributeLevels: { ...progression.standardAttributeLevels },
      standardAttributeCosts: { ...progression.standardAttributeCosts },
      rareUpgradeLevels: { ...progression.rareUpgradeLevels },
      rareUpgradeCosts: { ...progression.rareUpgradeCosts },
      rareUpgradeUnlocked: { ...progression.rareUpgradeUnlocked },
      statAllocations: {
        damage: progression.standardAttributeLevels.damage,
        shotsPerSecond: progression.standardAttributeLevels.fireRate,
        maxHealth: progression.standardAttributeLevels.maxHealth,
        movementSpeed: progression.standardAttributeLevels.movementSpeed,
      },
    },
    progression,
    nextEntityId: 1,
    zombiesKilled: 0,
  };
}

export function resizeGameState(
  state: GameState,
  width: number,
  height: number,
): void {
  assertArenaSize(width, height);
  const scaleX = width / state.arenaWidth;
  const scaleY = height / state.arenaHeight;
  const arenaObstacles = getArenaCollisionObstacles(
    state.arenaObstacles,
    state.barrels,
    state.militaryObjects,
  );
  state.arenaWidth = width;
  state.arenaHeight = height;

  for (const entity of [
    state.player,
    ...state.zombies,
    ...state.items,
  ]) {
    const resized = moveCircleInArena(
      { x: entity.x * scaleX, y: entity.y * scaleY },
      entity.radius,
      0,
      0,
      width,
      height,
      arenaObstacles,
    );
    entity.x = resized.x;
    entity.y = resized.y;
  }
  for (const turret of state.supportTurrets) {
    const resized = moveCircleInArena(
      { x: turret.x * scaleX, y: turret.y * scaleY },
      GAME_VISUAL_CONFIG.entity.supportTurretRadius,
      0,
      0,
      width,
      height,
      arenaObstacles,
    );
    turret.x = resized.x;
    turret.y = resized.y;
  }
  for (const cylinder of state.gasCylinders) {
    cylinder.x *= scaleX;
    cylinder.y *= scaleY;
    cylinder.originX *= scaleX;
    cylinder.originY *= scaleY;
  }
  for (const patch of state.oilFirePatches) {
    patch.x *= scaleX;
    patch.y *= scaleY;
    patch.radius *= Math.min(scaleX, scaleY);
  }
  for (const entity of state.contaminatedObjects) {
    entity.x *= scaleX;
    entity.y *= scaleY;
    if (entity.kind === 'contaminated-puddle') {
      entity.width *= scaleX;
      entity.height *= scaleY;
      entity.radiusX *= Math.min(scaleX, scaleY);
      entity.radiusY *= Math.min(scaleX, scaleY);
    } else {
      entity.width *= Math.min(scaleX, scaleY);
      entity.height *= Math.min(scaleX, scaleY);
    }
    if (entity.kind === 'chemical-tank' && entity.cloud) {
      entity.cloud.x *= scaleX;
      entity.cloud.y *= scaleY;
      entity.cloud.radiusX *= Math.min(scaleX, scaleY);
      entity.cloud.radiusY *= Math.min(scaleX, scaleY);
    }
    if (entity.kind === 'mutagen-container' && entity.spill) {
      entity.spill.radius *= Math.min(scaleX, scaleY);
      entity.spill.radiusX *= Math.min(scaleX, scaleY);
      entity.spill.radiusY *= Math.min(scaleX, scaleY);
    }
  }
}

export function resizeGameStateArenaMap(
  state: GameState,
  arenaMapSize: ArenaMapSize,
  width: number,
  height: number,
): void {
  const resolvedMapSize = arenaMapSize;
  if (state.arenaMapSize === resolvedMapSize) {
    resizeGameState(state, width, height);
    return;
  }
  assertArenaSize(width, height);

  const offsetX = (width - state.arenaWidth) / 2;
  const offsetY = (height - state.arenaHeight) / 2;
  for (const entity of [
    state.player,
    ...state.zombies,
    ...state.projectiles,
    ...state.items,
    ...state.hazards,
    ...state.supportTurrets,
  ]) {
    entity.x += offsetX;
    entity.y += offsetY;
  }
  state.impacts = state.impacts.map((impact) => ({
    ...impact,
    x: impact.x + offsetX,
    y: impact.y + offsetY,
  }));
  state.damageNumbers = state.damageNumbers.map((damage) => ({
    ...damage,
    x: damage.x + offsetX,
    y: damage.y + offsetY,
  }));
  state.collectionEffects = state.collectionEffects.map((effect) => ({
    ...effect,
    x: effect.x + offsetX,
    y: effect.y + offsetY,
  }));

  const previousLayout = getArenaLayoutPool(
    getArenaTheme(state.wave.currentWave).id,
  ).find((layout) => layout.id === state.wave.lastArenaLayoutId);
  const baseLayout = previousLayout ?? createArenaLayoutForWave(
    state.wave.currentWave,
  );
  const layout = createArenaLayoutForMapSize(baseLayout, resolvedMapSize);
  state.arenaWidth = width;
  state.arenaHeight = height;
  state.arenaMapSize = resolvedMapSize;
  state.arenaTheme = layout.theme;
  state.arenaObstacles = createArenaObstacleEntities(
    layout.obstacles,
    layout.theme,
    layout.coreObstacleCount ?? layout.obstacles.length,
  );
  state.wave.lastArenaLayoutId = baseLayout.id;
  state.arenaTransitionFrom = undefined;
  state.wave.arenaTransitionRemainingSeconds = 0;
  state.wave.transitionCountdownSeconds = 0;
  state.barrels = layout.barrels.map((barrel, index) => ({
    ...barrel,
    radius: ARENA_INTERACTION_CONFIG.barrelRadius,
    health: ARENA_INTERACTION_CONFIG.barrelHealth,
    maxHealth: ARENA_INTERACTION_CONFIG.barrelHealth,
    id: `${barrel.id}-${index}`,
  }));
  state.militaryObjects = createMilitaryOutpostObjects(
    layout.theme,
    `${layout.id}-${state.wave.currentWave}`,
    layout,
    resolvedMapSize === 'big' ? { width, height } : undefined,
  );
  state.contaminatedObjects = createContaminatedArenaObjects(
    layout,
    width,
    height,
  );
  state.gasCylinders = createIndustrialGasCylinders(layout, width, height);
  state.oilFirePatches = [];

  const collisionObstacles = getArenaCollisionObstacles(
    state.arenaObstacles,
    state.barrels,
    state.militaryObjects,
  );
  for (const entity of [
    state.player,
    ...state.zombies,
    ...state.items,
  ]) {
    const position = findCirclePositionInArena(
      entity,
      entity.radius,
      width,
      height,
      collisionObstacles,
    );
    entity.x = position.x;
    entity.y = position.y;
  }
  for (const turret of state.supportTurrets) {
    const position = findCirclePositionInArena(
      turret,
      GAME_VISUAL_CONFIG.entity.supportTurretRadius,
      width,
      height,
      collisionObstacles,
    );
    turret.x = position.x;
    turret.y = position.y;
  }
}

export function createGameStateSnapshot(state: GameState): GameStateSnapshot {
  return {
    gameMode: state.gameMode,
    campaignLevelId: state.campaignLevelId,
    arenaWidth: state.arenaWidth,
    arenaHeight: state.arenaHeight,
    arenaMapSize: state.arenaMapSize,
    elapsedSeconds: state.elapsedSeconds,
    player: { ...state.player },
    zombies: state.zombies.map((zombie) => ({ ...zombie })),
    projectiles: state.projectiles.map((projectile) => ({
      ...projectile,
      ...(projectile.hitZombieIds
        ? { hitZombieIds: [...projectile.hitZombieIds] }
        : {}),
    })),
    items: state.items.map((item) => ({ ...item })),
    hazards: state.hazards.map((hazard) => ({ ...hazard })),
    arenaObstacles: state.arenaObstacles.map((obstacle) => ({ ...obstacle })),
    militaryObjects: state.militaryObjects.map((object) => ({ ...object })),
    barrels: state.barrels.map((barrel) => ({ ...barrel })),
    gasCylinders: state.gasCylinders.map((cylinder) => ({
      ...cylinder,
      hitActorIds: [...cylinder.hitActorIds],
    })),
    oilFirePatches: state.oilFirePatches.map((patch) => ({ ...patch })),
    contaminatedObjects: state.contaminatedObjects.map(cloneContaminatedArenaEntity),
    arenaTheme: state.arenaTheme,
    ...(state.arenaTransitionFrom
      ? {
          arenaTransitionFrom: {
            obstacles: state.arenaTransitionFrom.obstacles.map((obstacle) => ({ ...obstacle })),
            barrels: state.arenaTransitionFrom.barrels.map((barrel) => ({ ...barrel })),
            gasCylinders: state.arenaTransitionFrom.gasCylinders?.map((cylinder) => ({
              ...cylinder,
              hitActorIds: [...cylinder.hitActorIds],
            })),
            oilFirePatches: state.arenaTransitionFrom.oilFirePatches?.map((patch) => ({ ...patch })),
            contaminatedObjects: state.arenaTransitionFrom.contaminatedObjects?.map(
              cloneContaminatedArenaEntity,
            ),
            militaryObjects: state.arenaTransitionFrom.militaryObjects?.map((object) => ({ ...object })),
            theme: state.arenaTransitionFrom.theme,
            elapsedSeconds: state.arenaTransitionFrom.elapsedSeconds,
          },
        }
      : {}),
    impacts: state.impacts.map((impact) => ({ ...impact })),
    damageNumbers: state.damageNumbers.map((damage) => ({ ...damage })),
    collectionEffects: state.collectionEffects.map((effect) => ({ ...effect })),
    activeEffects: state.activeEffects.map((effect) => ({ ...effect })),
    supportTurrets: state.supportTurrets.map((turret) => ({ ...turret })),
    bombs: state.bombs,
    turrets: state.turrets,
    wave: { ...state.wave },
    statistics: { ...state.statistics },
    progression: {
      ...state.progression,
      standard: { ...state.progression.standard },
      rare: { ...state.progression.rare },
      standardAttributeLevels: { ...state.progression.standardAttributeLevels },
      standardAttributeCosts: Object.fromEntries(
        Object.entries(state.progression.standardAttributeCosts).map(
          ([attribute, costs]) => [attribute, [...costs]],
        ),
      ) as RunProgressionState['standardAttributeCosts'],
      rareUpgradeLevels: { ...state.progression.rareUpgradeLevels },
      rareUpgradeCosts: Object.fromEntries(
        Object.entries(state.progression.rareUpgradeCosts).map(
          ([upgrade, costs]) => [upgrade, [...costs]],
        ),
      ) as RunProgressionState['rareUpgradeCosts'],
      rareUpgradeUnlocked: { ...state.progression.rareUpgradeUnlocked },
      rewardEventKeys: new Set(state.progression.rewardEventKeys),
    },
    score: calculateDeterministicScore(state.statistics),
    upgradePoints: state.statistics.upgradePoints,
    statAllocations: { ...state.statistics.statAllocations },
    statOptions: getRunStatOptions(
      state.player,
      state.progression.standardAttributeLevels,
    ),
    zombiesKilled: state.zombiesKilled,
  };
}

export function calculateDeterministicScore(
  statistics: Readonly<RunStatistics>,
): number {
  const killPoints =
    statistics.walkerKills * GAME_SCORING_CONFIG.walkerKillPoints +
    statistics.runnerKills * GAME_SCORING_CONFIG.runnerKillPoints +
    (statistics.eliteKills ?? 0) * GAME_SCORING_CONFIG.eliteKillBonus +
    (statistics.bossKills ?? 0) * GAME_SCORING_CONFIG.bossKillBonus;
  const clearedWavePoints =
    (statistics.highestWaveCleared * (statistics.highestWaveCleared + 1) / 2) *
    GAME_SCORING_CONFIG.waveClearPoints;
  return killPoints + clearedWavePoints;
}

export function getRunStatOptions(
  player: Readonly<PlayerEntity>,
  levels: Partial<Record<StandardAttributeId, number>> = {},
): RunStatOption[] {
  const nextLevel = (level: number | undefined) =>
    (level ?? 0) < Number.MAX_SAFE_INTEGER ? (level ?? 0) + 1 : level ?? 0;
  const canIncrease = (level: number | undefined) =>
    Number.isSafeInteger(level ?? 0) &&
    (level ?? 0) >= 0 &&
    (level ?? 0) < Number.MAX_SAFE_INTEGER;
  return [
    {
      attribute: 'damage',
      label: 'Weapon damage',
      description: 'Deal more damage with every projectile.',
      currentValue: player.damage,
      newValue: getNormalAttributeValue(
        'damage',
        PLAYER_CONFIG.startingDamage,
        nextLevel(levels.damage),
      ),
      nextLevelEffect: canIncrease(levels.damage)
        ? STANDARD_ATTRIBUTE_DEFINITIONS.damage.effectText
        : 'Numeric level limit reached',
      cost: getNormalAttributeCost('damage', levels.damage ?? 0),
      canIncrease: canIncrease(levels.damage),
      unit: 'damage/shot',
    },
    {
      attribute: 'shotsPerSecond',
      label: 'Rapid fire',
      description: 'Fire more often while keeping manual aim.',
      currentValue: player.shotsPerSecond,
      newValue: getNormalAttributeValue(
        'fireRate',
        PLAYER_CONFIG.startingShotsPerSecond,
        nextLevel(levels.fireRate),
      ),
      nextLevelEffect: canIncrease(levels.fireRate)
        ? STANDARD_ATTRIBUTE_DEFINITIONS.fireRate.effectText
        : 'Numeric level limit reached',
      cost: getNormalAttributeCost('fireRate', levels.fireRate ?? 0),
      canIncrease: canIncrease(levels.fireRate),
      unit: 'shots/second',
    },
    {
      attribute: 'maxHealth',
      label: 'Maximum health',
      description: 'Increase your maximum health.',
      currentValue: player.maxHealth,
      newValue: getNormalAttributeValue(
        'maxHealth',
        PLAYER_CONFIG.startingHealth,
        nextLevel(levels.maxHealth),
      ),
      nextLevelEffect: canIncrease(levels.maxHealth)
        ? STANDARD_ATTRIBUTE_DEFINITIONS.maxHealth.effectText
        : 'Numeric level limit reached',
      cost: getNormalAttributeCost('maxHealth', levels.maxHealth ?? 0),
      canIncrease: canIncrease(levels.maxHealth),
      unit: 'health',
    },
    {
      attribute: 'movementSpeed',
      label: 'Movement speed',
      description: 'Move faster to dodge and reposition.',
      currentValue: player.movementSpeed,
      newValue: getNormalAttributeValue(
        'movementSpeed',
        PLAYER_CONFIG.movementSpeed,
        nextLevel(levels.movementSpeed),
      ),
      nextLevelEffect: canIncrease(levels.movementSpeed)
        ? STANDARD_ATTRIBUTE_DEFINITIONS.movementSpeed.effectText
        : 'Numeric level limit reached',
      cost: getNormalAttributeCost('movementSpeed', levels.movementSpeed ?? 0),
      canIncrease: canIncrease(levels.movementSpeed),
      unit: 'units/second',
    },
  ];
}

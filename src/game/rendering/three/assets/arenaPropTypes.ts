import type * as THREE from 'three';

export type ArenaPropTheme =
  | 'military'
  | 'industrial'
  | 'contaminated'
  | 'urban'
  | 'bunker';

export type ArenaPropState =
  | 'intact'
  | 'damaged'
  | 'destroyed'
  | 'idle'
  | 'warning'
  | 'active'
  | 'cooldown'
  | 'aftermath'
  | 'moving'
  | 'firing';

export type ArenaPropType =
  | 'crate'
  | 'barricade'
  | 'wall'
  | 'cover'
  | 'explosiveBarrel'
  | 'gasCylinder'
  | 'sandbagBarricade'
  | 'militaryAmmoCrate'
  | 'fuelDrum'
  | 'razorWire'
  | 'abandonedTurret'
  | 'militarySupplyCrate'
  | 'oilBarrel'
  | 'electricGenerator'
  | 'movingWall'
  | 'steamPipe'
  | 'industrialCrate'
  | 'toxicBarrel'
  | 'chemicalTank'
  | 'mutagenContainer'
  | 'leakingPipe'
  | 'contaminatedPuddle'
  | 'biohazardWasteBin'
  | 'brokenVentilationFan';

export interface ArenaPropOptions {
  readonly type: ArenaPropType;
  readonly theme: ArenaPropTheme;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly state?: ArenaPropState;
  readonly rotationY?: number;
}

export interface ArenaPropVisual {
  readonly root: THREE.Group;
  setState(state: ArenaPropState): void;
  dispose(): void;
}

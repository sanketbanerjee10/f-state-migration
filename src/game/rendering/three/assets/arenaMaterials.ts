import * as THREE from 'three';
import type { ArenaPropTheme } from './arenaPropTypes';

export const ARENA_PROP_PALETTES = {
  military: {
    crate: '#667257',
    barricade: '#747C70',
    wall: '#738084',
    cover: '#718273',
    barrel: '#A64E3D',
    hazard: '#D5A837',
    metal: '#77736D',
    darkMetal: '#252A2C',
    wood: '#796747',
    fabric: '#A69A73',
  },
  industrial: {
    crate: '#805638',
    barricade: '#77716D',
    wall: '#77716E',
    cover: '#896C57',
    barrel: '#B64B3F',
    hazard: '#D8A52D',
    metal: '#817B73',
    darkMetal: '#292A2A',
    wood: '#775B42',
    fabric: '#95836B',
  },
  contaminated: {
    crate: '#6E8276',
    barricade: '#8C9C91',
    wall: '#718889',
    cover: '#728778',
    barrel: '#7FA33F',
    hazard: '#B6C75B',
    metal: '#70827C',
    darkMetal: '#273431',
    wood: '#66776B',
    fabric: '#9AAE91',
  },
  urban: {
    crate: '#86634F',
    barricade: '#76636D',
    wall: '#77717A',
    cover: '#81717B',
    barrel: '#A65D4C',
    hazard: '#D0A14A',
    metal: '#77737A',
    darkMetal: '#2E2932',
    wood: '#765541',
    fabric: '#9B8990',
  },
  bunker: {
    crate: '#52677A',
    barricade: '#607688',
    wall: '#62778A',
    cover: '#607D8C',
    barrel: '#A45D4C',
    hazard: '#D0A14A',
    metal: '#71899A',
    darkMetal: '#26313D',
    wood: '#526273',
    fabric: '#91A4A9',
  },
} as const;

export function createArenaPropMaterials(theme: ArenaPropTheme) {
  const palette = ARENA_PROP_PALETTES[theme];
  const make = (color: string, roughness = 0.82, metalness = 0.12) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  return {
    crate: make(palette.crate, 0.9, 0.08),
    barricade: make(palette.barricade, 0.88, 0.16),
    wall: make(palette.wall, 0.96, 0.02),
    cover: make(palette.cover, 0.95, 0.02),
    barrel: make(palette.barrel, 0.68, 0.48),
    hazard: make(palette.hazard, 0.72, 0.22),
    darkMetal: make(palette.darkMetal, 0.58, 0.72),
    metal: make(palette.metal, 0.58, 0.68),
    wood: make(palette.wood, 0.94, 0.02),
    fabric: make(palette.fabric, 1, 0),
    trim: make('#343A3B', 0.78, 0.28),
  };
}

export type ArenaPropMaterials = ReturnType<typeof createArenaPropMaterials>;

const themeMaterialCache = new Map<
  ArenaPropTheme,
  { readonly materials: ArenaPropMaterials; references: number }
>();

export function acquireArenaPropMaterials(theme: ArenaPropTheme): ArenaPropMaterials {
  let cached = themeMaterialCache.get(theme);
  if (!cached) {
    cached = { materials: createArenaPropMaterials(theme), references: 0 };
    themeMaterialCache.set(theme, cached);
  }
  cached.references += 1;
  return cached.materials;
}

export function releaseArenaPropMaterials(theme: ArenaPropTheme): void {
  const cached = themeMaterialCache.get(theme);
  if (!cached) throw new Error(`Arena prop materials for "${theme}" were not acquired.`);
  cached.references -= 1;
  if (cached.references > 0) return;
  Object.values(cached.materials).forEach((material) => material.dispose());
  themeMaterialCache.delete(theme);
}

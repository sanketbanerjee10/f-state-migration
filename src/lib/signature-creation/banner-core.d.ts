export type Rect = { x: number; y: number; w: number; h: number };
export type FitMode = 'auto' | 'parts' | 'fit' | 'fill' | 'stretch';
export type BannerTags = {
  size: string;
  mspace: string;
  lineHeight: string;
  fill: string;
};
export type BannerOptions = {
  width: number;
  height: number;
  fit: FitMode;
  parts: Rect[] | null;
  maxStretch: number;
  position: number;
  mode: 'sharp' | 'smooth';
  colors: number;
  keepThinLines: boolean;
  background: string | null;
  crop: Rect | null;
  edits: Map<string, string> | null;
  limit: number;
  tags: BannerTags;
};
export type LayoutBlock = { s: Rect; d: Rect };
export type BannerResult = {
  code: string;
  grid: string[][];
  colorsUsed: number;
  exact: boolean;
  overLimit: boolean;
};
export type BannerImage = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

export const DEFAULTS: BannerOptions;
export function detectBackground(img: BannerImage): string;
export function autoParts(img: BannerImage, options: BannerOptions & { background: string }): Rect[];
export function layout(img: BannerImage, options: BannerOptions & { background: string }): LayoutBlock[];
export function encode(grid: string[][], tags?: BannerTags): string;
export function decode(code: string): string[][];
export function convert(img: BannerImage, options?: Partial<BannerOptions>): BannerResult;

import type { PersonalMapAllianceInput } from './personalMapApi';

export const MAX_PERSONAL_MAP_ALLIANCES = 10;
export const MAX_PERSONAL_MAP_PLAYERS = 40;
export const MAX_PERSONAL_ALLIANCE_TAG_LENGTH = 4;
export const MAX_PERSONAL_ALLIANCE_NAME_LENGTH = 12;

export type AllianceDraftError =
  | 'required_tag'
  | 'required'
  | 'too_long'
  | 'too_long_tag'
  | 'invalid_color'
  | 'duplicate_name'
  | 'duplicate_tag'
  | 'minimum'
  | 'maximum';

const ASCII_WHITESPACE = /[ \t\n\v\f\r]+/g;
const ASCII_WHITESPACE_EDGES = /^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g;

export function normalizePersonalAllianceName(name: string): string {
  return name.replace(ASCII_WHITESPACE_EDGES, '').replace(ASCII_WHITESPACE, ' ');
}

export function normalizePersonalAllianceTag(tag: string): string {
  return tag.replace(/[ \t\n\v\f\r]+/g, '').replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, '').toUpperCase();
}

export function validatePersonalAllianceDrafts(
  alliances: readonly PersonalMapAllianceInput[],
  maxCount = MAX_PERSONAL_MAP_ALLIANCES,
): AllianceDraftError | null {
  if (alliances.length < 1) return 'minimum';
  if (alliances.length > maxCount) return 'maximum';

  const names = new Set<string>();
  const tags = new Set<string>();
  for (const alliance of alliances) {
    const tag = normalizePersonalAllianceTag(alliance.tag);
    if (!tag) return 'required_tag';
    if (tag.length > MAX_PERSONAL_ALLIANCE_TAG_LENGTH) return 'too_long_tag';
    const name = normalizePersonalAllianceName(alliance.name);
    if (name.length > MAX_PERSONAL_ALLIANCE_NAME_LENGTH) return 'too_long';
    if (!/^#[0-9a-f]{6}$/i.test(alliance.color)) return 'invalid_color';
    const canonicalName = name.toLowerCase();
    if (canonicalName && names.has(canonicalName)) return 'duplicate_name';
    if (canonicalName) names.add(canonicalName);
    if (tags.has(tag)) return 'duplicate_tag';
    tags.add(tag);
  }
  return null;
}

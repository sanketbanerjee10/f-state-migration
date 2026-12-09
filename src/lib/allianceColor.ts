interface ColorCandidate {
  color: string;
  lab: [number, number, number];
}

const MIN_ALLIANCE_COLOR_DISTANCE = 30;
const HSL_SATURATIONS = [0.82, 0.96];
const HSL_LIGHTNESSES = [0.45, 0.55, 0.65];

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const hueSection = hue / 60;
  const secondComponent = chroma * (1 - Math.abs((hueSection % 2) - 1));
  const [red, green, blue] = hueSection < 1
    ? [chroma, secondComponent, 0]
    : hueSection < 2
      ? [secondComponent, chroma, 0]
      : hueSection < 3
        ? [0, chroma, secondComponent]
        : hueSection < 4
          ? [0, secondComponent, chroma]
          : hueSection < 5
            ? [secondComponent, 0, chroma]
            : [chroma, 0, secondComponent];
  const offset = lightness - chroma / 2;
  const toHex = (value: number) =>
    Math.round((value + offset) * 255).toString(16).padStart(2, '0');
  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`.toUpperCase();
}

function hexToLab(color: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(color);
  if (!match) return null;

  const [red, green, blue] = [0, 2, 4].map((index) => {
    const channel = Number.parseInt(match[1]!.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const x = (red! * 0.4124564 + green! * 0.3575761 + blue! * 0.1804375) / 0.95047;
  const y = red! * 0.2126729 + green! * 0.7151522 + blue! * 0.072175;
  const z = (red! * 0.0193339 + green! * 0.119192 + blue! * 0.9503041) / 1.08883;
  const labCurve = (value: number) =>
    value > 0.008856451679 ? Math.cbrt(value) : (7.787037037 * value) + 16 / 116;
  const fx = labCurve(x);
  const fy = labCurve(y);
  const fz = labCurve(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function colorDistance(first: ColorCandidate['lab'], second: ColorCandidate['lab']): number {
  return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

const ALLIANCE_COLOR_CANDIDATES: ColorCandidate[] = [];
for (let hue = 0; hue < 360; hue += 1) {
  for (const saturation of HSL_SATURATIONS) {
    for (const lightness of HSL_LIGHTNESSES) {
      const color = hslToHex(hue, saturation, lightness);
      const lab = hexToLab(color);
      if (lab) ALLIANCE_COLOR_CANDIDATES.push({ color, lab });
    }
  }
}

export function getRandomDistinctAllianceColor(existingColors: string[]): string {
  const existingLabs = existingColors
    .map(hexToLab)
    .filter((lab): lab is [number, number, number] => lab !== null);
  if (existingLabs.length === 0) {
    return ALLIANCE_COLOR_CANDIDATES[Math.floor(Math.random() * ALLIANCE_COLOR_CANDIDATES.length)]!.color;
  }

  let bestDistance = -1;
  let bestCandidates: ColorCandidate[] = [];
  const distinctCandidates: ColorCandidate[] = [];

  for (const candidate of ALLIANCE_COLOR_CANDIDATES) {
    const nearestDistance = Math.min(
      ...existingLabs.map((existingLab) => colorDistance(candidate.lab, existingLab)),
    );
    if (nearestDistance >= MIN_ALLIANCE_COLOR_DISTANCE) distinctCandidates.push(candidate);
    if (nearestDistance > bestDistance) {
      bestDistance = nearestDistance;
      bestCandidates = [candidate];
    } else if (nearestDistance === bestDistance) {
      bestCandidates.push(candidate);
    }
  }

  const candidates = distinctCandidates.length > 0 ? distinctCandidates : bestCandidates;
  return candidates[Math.floor(Math.random() * candidates.length)]!.color;
}

export function areAllianceColorsDistinct(firstColor: string, secondColor: string): boolean {
  const firstLab = hexToLab(firstColor);
  const secondLab = hexToLab(secondColor);
  return firstLab !== null &&
    secondLab !== null &&
    colorDistance(firstLab, secondLab) >= MIN_ALLIANCE_COLOR_DISTANCE;
}

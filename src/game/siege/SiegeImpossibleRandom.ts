export function hashSeed(...values: Array<number | string>): number {
  let hash = 0x811c9dc5;
  for (const value of values) {
    const text = `${value}|`;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    if (!Number.isFinite(seed)) {
      throw new RangeError('Impossible random seed must be finite.');
    }
    this.state = seed >>> 0 || 0x6d2b79f5;
  }

  next(): number {
    let value = (this.state += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  }

  int(min: number, max: number): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
      throw new RangeError(`Invalid Impossible random integer range: ${min}..${max}.`);
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot choose from an empty Impossible random selection.');
    }
    return items[this.int(0, items.length - 1)]!;
  }

  weightedIndex(weights: readonly number[]): number {
    const validWeights = weights.map((weight) => (
      Math.max(0, Number.isFinite(weight) ? weight : 0)
    ));
    const total = validWeights.reduce((sum, weight) => sum + weight, 0);
    if (!Number.isFinite(total) || total <= 0) {
      throw new RangeError('Impossible weighted selection requires a positive finite weight.');
    }
    let roll = this.next() * total;
    for (let index = 0; index < validWeights.length; index += 1) {
      roll -= validWeights[index]!;
      if (roll < 0) return index;
    }
    return validWeights.length - 1;
  }

  range(min: number, max: number): number {
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) {
      throw new RangeError(`Invalid Impossible random range: ${min}..${max}.`);
    }
    return min + (max - min) * this.next();
  }

  chance(probability: number): boolean {
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new RangeError('Impossible random probability must be between zero and one.');
    }
    return this.next() < probability;
  }

  exponential(): number {
    return -Math.log(1 - this.next());
  }
}

export function stream(seed: number, ...labels: Array<string | number>): SeededRandom {
  return new SeededRandom(hashSeed(seed, ...labels));
}

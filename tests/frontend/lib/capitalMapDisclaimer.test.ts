import { describe, expect, it } from 'vitest';
import {
  acknowledgeCanyonClashMapDisclaimer,
  acknowledgeCapitalMapDisclaimer,
  acknowledgeVolcanoMapDisclaimer,
  hasAcknowledgedCanyonClashMapDisclaimer,
  hasAcknowledgedCapitalMapDisclaimer,
  hasAcknowledgedVolcanoMapDisclaimer,
} from '@/lib/capitalMapDisclaimer';

function createStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe('Capital Map disclaimer acknowledgement', () => {
  it('remains dismissed for the same local day and reappears the next day', () => {
    const storage = createStorage();
    const today = new Date(2026, 11, 19, 9);

    expect(hasAcknowledgedCapitalMapDisclaimer(today, storage)).toBe(false);
    acknowledgeCapitalMapDisclaimer(today, storage);
    expect(hasAcknowledgedCapitalMapDisclaimer(new Date(2026, 11, 19, 22), storage)).toBe(true);
    expect(hasAcknowledgedCapitalMapDisclaimer(new Date(2026, 11, 20, 0), storage)).toBe(false);
  });
});

describe('Volcano Map disclaimer acknowledgement', () => {
  it('remains dismissed for the same local day and reappears the next day', () => {
    const storage = createStorage();
    const today = new Date(2026, 11, 19, 9);

    expect(hasAcknowledgedVolcanoMapDisclaimer(today, storage)).toBe(false);
    acknowledgeVolcanoMapDisclaimer(today, storage);
    expect(hasAcknowledgedVolcanoMapDisclaimer(new Date(2026, 11, 19, 22), storage)).toBe(true);
    expect(hasAcknowledgedVolcanoMapDisclaimer(new Date(2026, 11, 20, 0), storage)).toBe(false);
  });

  it('tracks acknowledgement separately from the Capital Map', () => {
    const storage = createStorage();
    const today = new Date(2026, 11, 19, 9);

    acknowledgeCapitalMapDisclaimer(today, storage);
    expect(hasAcknowledgedVolcanoMapDisclaimer(today, storage)).toBe(false);
  });
});

describe('Canyon Clash Map disclaimer acknowledgement', () => {
  it('remains dismissed for the same local day and reappears the next day', () => {
    const storage = createStorage();
    const today = new Date(2026, 11, 19, 9);

    expect(hasAcknowledgedCanyonClashMapDisclaimer(today, storage)).toBe(false);
    acknowledgeCanyonClashMapDisclaimer(today, storage);
    expect(hasAcknowledgedCanyonClashMapDisclaimer(new Date(2026, 11, 19, 22), storage)).toBe(true);
    expect(hasAcknowledgedCanyonClashMapDisclaimer(new Date(2026, 11, 20, 0), storage)).toBe(false);
  });

  it('tracks acknowledgement separately from the other map disclaimers', () => {
    const storage = createStorage();
    const today = new Date(2026, 11, 19, 9);

    acknowledgeCapitalMapDisclaimer(today, storage);
    acknowledgeVolcanoMapDisclaimer(today, storage);
    expect(hasAcknowledgedCanyonClashMapDisclaimer(today, storage)).toBe(false);
  });
});

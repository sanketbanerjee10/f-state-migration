import { describe, expect, it } from 'vitest';
import {
  acknowledgeCapitalMapDisclaimer,
  hasAcknowledgedCapitalMapDisclaimer,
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

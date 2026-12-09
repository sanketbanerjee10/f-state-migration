import { describe, expect, it } from 'vitest';
import { SerializedSaveQueue } from '@/lib/serializedSaveQueue';

describe('SerializedSaveQueue', () => {
  it('runs saves in enqueue order and continues after a failure', async () => {
    const queue = new SerializedSaveQueue();
    const events: string[] = [];
    const first = queue.enqueue(async () => {
      events.push('first:start');
      await Promise.resolve();
      events.push('first:end');
      throw new Error('save failed');
    });
    const second = queue.enqueue(async () => {
      events.push('second');
      return 'saved';
    });

    await expect(first).rejects.toThrow('save failed');
    await expect(second).resolves.toBe('saved');
    expect(events).toEqual(['first:start', 'first:end', 'second']);
  });
});

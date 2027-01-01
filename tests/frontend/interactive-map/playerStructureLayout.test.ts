import { describe, expect, it } from 'vitest';
import {
  getPlayerHqDisplayPosition,
  PLAYER_HQ_POSITION_TRANSITION_DURATION_MS,
} from '@/lib/playerStructureLayout';

describe('player HQ position transitions', () => {
  it('slides HQ structures from their saved position to the selected mode position in one second', () => {
    const transition = {
      fromPositions: new Map([['player-structure-1', { x: 10, y: 20 }]]),
      startedAt: 100,
    };
    const city = { id: 'player-structure-1', x: 110, y: 220 };

    expect(getPlayerHqDisplayPosition(city, transition, 100)).toEqual({ x: 10, y: 20 });
    expect(getPlayerHqDisplayPosition(
      city,
      transition,
      transition.startedAt + PLAYER_HQ_POSITION_TRANSITION_DURATION_MS,
    )).toEqual({ x: 110, y: 220 });
  });

  it('does not animate non-HQ structures', () => {
    const transition = {
      fromPositions: new Map([['city-military', { x: 10, y: 20 }]]),
      startedAt: 100,
    };

    expect(getPlayerHqDisplayPosition(
      { id: 'city-military', x: 110, y: 220 },
      transition,
      600,
    )).toEqual({ x: 110, y: 220 });
  });
});

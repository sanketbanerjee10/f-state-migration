import { useEffect, useState } from 'react';
import { GameCanvas } from '@/components/game/GameCanvas';
import { GamePlayerAuthProvider } from '@/components/game/GamePlayerAuthProvider';
import { SiegeGame } from '@/components/game/SiegeGame';
import {
  clearSiegeNavigationState,
  getSiegeNavigationState,
  setSiegeNavigationState,
} from '@/game/siege/SiegeNavigation';

function hasSiegeRequest(): boolean {
  if (typeof window === 'undefined') return false;
  return getSiegeNavigationState(window.location.search) !== null;
}

export function GamePage() {
  const [siegeModeOpen, setSiegeModeOpen] = useState(hasSiegeRequest);
  const [siegeGameplayActive, setSiegeGameplayActive] = useState(false);

  useEffect(() => {
    const handlePopState = () => {
      const siegeRequested = hasSiegeRequest();
      setSiegeModeOpen(siegeRequested);
      if (!siegeRequested) setSiegeGameplayActive(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openSiege = () => {
    setSiegeNavigationState({ screen: 'difficulty' }, false);
    setSiegeModeOpen(true);
  };

  const closeSiege = () => {
    clearSiegeNavigationState();
    setSiegeModeOpen(false);
    setSiegeGameplayActive(false);
  };

  return (
    <main className="game-screen" data-testid="game-page">
      <GamePlayerAuthProvider>
        <GameCanvas
          onOpenSiege={openSiege}
          siegeGameplayActive={siegeGameplayActive}
        />
        {siegeModeOpen && (
          <SiegeGame
            onExit={closeSiege}
            onGameStart={() => setSiegeGameplayActive(true)}
          />
        )}
      </GamePlayerAuthProvider>
    </main>
  );
}

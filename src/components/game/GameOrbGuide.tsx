import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameItemType } from '@/game/core/GameState';
import { GameGuideDetailDialog } from './GameGuideDetailDialog';

const GAME_ITEM_TYPES = [
  'health',
  'damage',
  'rapidFire',
  'shield',
  'bomb',
  'magnet',
  'turret',
  'cursed',
  'rareGold',
] as const satisfies readonly GameItemType[];

export function GameOrbGuideSection() {
  const { t } = useTranslation();
  const [selectedOrb, setSelectedOrb] = useState<GameItemType | null>(null);

  return (
    <section
      className="game-orb-guide game-guide-section"
      aria-labelledby="game-orb-guide-title"
    >
      <div className="game-guide-section-heading">
        <span className="game-guide-eyebrow">{t('game.orbs.supplies')}</span>
        <div className="game-guide-section-heading-row">
          <div className="game-guide-section-index" aria-hidden="true">01</div>
          <h2 id="game-orb-guide-title">{t('game.orbs.title')}</h2>
        </div>
        <p className="game-guide-section-description">
          {t('game.orbs.description')}
        </p>
      </div>

      <div className="game-orb-guide-grid">
        {GAME_ITEM_TYPES.map((type) => {
          const name = t(`game.orbs.${type}Name`);
          const description = t(`game.orbs.${type}Description`);

          return (
            <button
              className="game-orb-guide-card"
              type="button"
              key={type}
              aria-haspopup="dialog"
              aria-label={t('game.orbs.viewDetails', { name })}
              onClick={() => setSelectedOrb(type)}
            >
              <div className="game-orb-guide-card-copy">
                <div className="game-orb-guide-name">
                  <h3>{name}</h3>
                  {type === 'rareGold' && (
                    <span className="game-orb-guide-rare-label">{t('game.orbs.rare')}</span>
                  )}
                </div>
                <p>{description}</p>
              </div>
            </button>
          );
        })}
      </div>
      {selectedOrb && (
        <GameGuideDetailDialog
          title={t(`game.orbs.${selectedOrb}Name`)}
          onClose={() => setSelectedOrb(null)}
        >
          <p>{t(`game.orbs.${selectedOrb}Details`)}</p>
        </GameGuideDetailDialog>
      )}
    </section>
  );
}

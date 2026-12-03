import type { GameSettings } from '@/game/core/GameSettings';
import { useTranslation } from 'react-i18next';
import type { SiegeRuntimeState } from '@/game/siege/SiegeEngine';
import { GameEnemyGuide } from './GameEnemyGuide';
import { GameFranchiseWordmark } from './GameFranchiseWordmark';
import { GamePauseQuickAccess } from './GamePauseQuickAccess';
import { GameSettingsPanel } from './GameSettingsPanel';
import type { ActiveSiegeRun } from './siege/SiegeGameUtils';
import { SiegeModal } from './SiegeModal';

export type SiegePauseView = 'menu' | 'settings' | 'enemy-guide';

interface SiegeRunOverlaysProps {
  readonly run: ActiveSiegeRun;
  readonly runtime: SiegeRuntimeState;
  readonly engineError: string | null;
  readonly saveError: string | null;
  readonly stars: number;
  readonly score: number;
  readonly bestImpossibleScore: number | null;
  readonly settings: GameSettings;
  readonly settingsError: string | null;
  readonly pauseView: SiegePauseView;
  readonly onExit: () => void;
  readonly onResume: () => void;
  readonly onPauseViewChange: (view: SiegePauseView) => void;
  readonly onSettingsChange: (settings: GameSettings) => void;
  readonly onMainMenu: () => void;
  readonly onPlayAgain: () => void;
  readonly onChooseLevel: () => void;
  readonly onNextLevel?: () => void;
}

export function SiegeRunOverlays({
  run,
  runtime,
  engineError,
  saveError,
  stars,
  score,
  bestImpossibleScore,
  settings,
  settingsError,
  pauseView,
  onExit,
  onResume,
  onPauseViewChange,
  onSettingsChange,
  onMainMenu,
  onPlayAgain,
  onChooseLevel,
  onNextLevel,
}: SiegeRunOverlaysProps) {
  const { t } = useTranslation();

  if (engineError) {
    return (
      <SiegeModal title={t('game.siege.title')} size="compact">
        <p role="alert">{t('game.siege.engineError', { error: engineError })}</p>
        <div className="game-menu-actions">
          <button className="game-menu-secondary" type="button" onClick={onExit}>
            {t('game.siege.back')}
          </button>
        </div>
      </SiegeModal>
    );
  }

  if (runtime.phase === 'paused') {
    const backLabel = t('game.menu.backToPauseMenu');

    return (
      <>
        <SiegeModal
          title={t('game.siege.paused')}
          size="compact"
          ariaModal={pauseView === 'menu'}
        >
          <GamePauseQuickAccess
            onResume={onResume}
            onOpenSettings={() => onPauseViewChange('settings')}
            onOpenFieldGuide={() => onPauseViewChange('enemy-guide')}
            onRestart={onPlayAgain}
            onReturnToMenu={onMainMenu}
            tutorialMode={false}
            showHeading={false}
          />
        </SiegeModal>
        {pauseView === 'settings' && (
          <>
            <button
              className="game-settings-backdrop"
              type="button"
              aria-label={t('game.menu.closeSettings')}
              onClick={() => onPauseViewChange('menu')}
            />
            <section
              className="game-settings-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="game-settings-title"
              onKeyDown={(event) => {
                if (event.key === 'Escape') onPauseViewChange('menu');
              }}
            >
              <GameSettingsPanel
                settings={settings}
                error={settingsError}
                audioError={null}
                onChange={onSettingsChange}
                onBack={() => onPauseViewChange('menu')}
                backLabel={backLabel}
              />
            </section>
          </>
        )}
        {pauseView === 'enemy-guide' && (
          <>
            <button
              className="game-guide-backdrop"
              type="button"
              aria-label={t('game.menu.closeGuides')}
              onClick={() => onPauseViewChange('menu')}
            />
            <section
              className="game-guide-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="game-enemy-guide-title"
              onKeyDown={(event) => {
                if (event.key === 'Escape') onPauseViewChange('menu');
              }}
            >
              <GameEnemyGuide
                onBack={() => onPauseViewChange('menu')}
                backLabel={backLabel}
              />
            </section>
          </>
        )}
      </>
    );
  }

  if (runtime.phase !== 'won' && runtime.phase !== 'lost') return null;

  if (run.data.difficulty === 'impossible') {
    return (
      <>
        <div className="game-modal-backdrop game-siege-backdrop" aria-hidden="true" />
        <section
          className="game-phase-panel game-phase-panel-compact afterhours-run-summary game-siege-impossible-summary"
          role="dialog"
          aria-modal="true"
          aria-labelledby="siege-impossible-summary-brand"
        >
          <div className="afterhours-run-summary__ambient" aria-hidden="true">
            <span className="afterhours-run-summary__orb afterhours-run-summary__orb--one" />
            <span className="afterhours-run-summary__orb afterhours-run-summary__orb--two" />
            <span className="afterhours-run-summary__stars" />
          </div>
          <div className="afterhours-run-summary__content">
            <header className="afterhours-run-summary__header">
              <p
                id="siege-impossible-summary-brand"
                className="game-dialog-wordmark afterhours-run-summary__brand"
              >
                <GameFranchiseWordmark />
              </p>
              <div className="game-pause-moon afterhours-run-summary__moon" aria-hidden="true">
                <span className="game-pause-moon-halo" />
                <span className="game-pause-moon-core">☾</span>
                <span className="game-pause-moon-star game-pause-moon-star-one">✦</span>
                <span className="game-pause-moon-star game-pause-moon-star-two">·</span>
              </div>
            </header>
            <section
              className="afterhours-run-summary__score"
              aria-label={t('game.results.finalScore')}
            >
              <div className="afterhours-run-summary__score-topline">
                <span className="afterhours-run-summary__score-icon" aria-hidden="true">✦</span>
                <span>{t('game.results.finalScore')}</span>
                <span className="afterhours-run-summary__score-icon" aria-hidden="true">✦</span>
              </div>
              <strong>{score.toLocaleString()}</strong>
              {bestImpossibleScore !== null && (
                <p className="afterhours-run-summary__personal-best">
                  {t('game.siege.bestScore')}: {bestImpossibleScore.toLocaleString()}
                </p>
              )}
            </section>
            <footer className="afterhours-run-summary__footer">
              <div className="game-menu-actions game-result-actions afterhours-run-summary__actions">
                <button
                  className="game-menu-secondary afterhours-run-summary__menu"
                  type="button"
                  onClick={onMainMenu}
                >
                  <span className="afterhours-run-summary__action-icon afterhours-run-summary__action-icon--muted" aria-hidden="true">⌂</span>
                  <span>{t('game.siege.mainMenu')}</span>
                </button>
                <button
                  className="game-menu-primary afterhours-run-summary__play"
                  type="button"
                  onClick={onPlayAgain}
                >
                  <span className="afterhours-run-summary__action-icon" aria-hidden="true">↻</span>
                  <span>{t('game.siege.playAgain')}</span>
                </button>
              </div>
            </footer>
          </div>
        </section>
      </>
    );
  }

  return (
    <SiegeModal
      title={t(runtime.phase === 'won' ? 'game.siege.won' : 'game.siege.lost')}
      size="compact"
    >
      <p className="game-panel-eyebrow">{run.level.name}</p>
      <p className="game-siege-result-stars" aria-label={t('game.siege.stars', { count: stars })}>
        <span aria-hidden="true">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</span>
        <span className="game-siege-result-stars-count">
          {t('game.siege.stars', { count: stars })}
        </span>
      </p>
      <p>{t('game.siege.survivors', { count: runtime.troops })}</p>
      {saveError && (
        <p className="game-siege-save-error" role="status">
          {t('game.siege.progressSaveError', { error: saveError })}
        </p>
      )}
      {runtime.phase === 'won' ? (
        <div className="game-menu-actions game-siege-result-actions game-siege-result-actions-won">
          <button
            className="game-menu-primary game-siege-result-action game-siege-result-next"
            type="button"
            onClick={onNextLevel ?? onChooseLevel}
          >
            {onNextLevel
              ? t('game.results.nextLevel')
              : t('game.siege.continue')}
          </button>
          <button
            className="game-menu-secondary game-siege-result-action"
            type="button"
            onClick={onPlayAgain}
          >
            <span className="game-siege-result-icon" aria-hidden="true">↻</span>
            <span>{t('game.siege.playAgain')}</span>
          </button>
          <button
            className="game-menu-secondary game-siege-result-action"
            type="button"
            onClick={onMainMenu}
          >
            <span className="game-siege-result-icon" aria-hidden="true">⌂</span>
            <span>{t('game.siege.mainMenu')}</span>
          </button>
        </div>
      ) : (
        <div className="game-menu-actions game-siege-result-actions game-siege-result-actions-lost">
          <button
            className="game-menu-secondary game-siege-result-action"
            type="button"
            onClick={onMainMenu}
          >
            <span className="game-siege-result-icon" aria-hidden="true">⌂</span>
            <span>{t('game.siege.mainMenu')}</span>
          </button>
          <button
            className="game-menu-primary game-siege-result-action"
            type="button"
            onClick={onPlayAgain}
          >
            <span className="game-siege-result-icon" aria-hidden="true">↻</span>
            <span>{t('game.siege.playAgain')}</span>
          </button>
        </div>
      )}
    </SiegeModal>
  );
}

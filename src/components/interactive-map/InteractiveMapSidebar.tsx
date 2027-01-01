import { useEffect, useRef } from 'react';
import { Check, ChevronLeft, Images, Import, Pencil, Plus, UserRound, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PersonalMapSummary } from '@/lib/personalMapApi';
import { PersonalMapSelector } from './PersonalMapSelector';

export interface InteractiveMapAlliance {
  id: string | number;
  tag: string;
  name: string;
  color: string;
}

interface UnassignedLevel {
  level: number;
  count: number;
}

interface InteractiveMapSidebarProps {
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isCollapsed: boolean;
  isDesktopCollapsed: boolean;
  onToggleDesktop: () => void;
  personalMaps?: PersonalMapSummary[];
  selectedMapId?: string | null;
  mapsLoading?: boolean;
  onMapChange?: (mapId: string) => void;
  onCreateMap?: () => void;
  mapName?: string;
  isRenamingMap?: boolean;
  renameMapValue?: string;
  renameMapBusy?: boolean;
  renameMapError?: string | null;
  onRenameMap?: () => void;
  onRenameMapValueChange?: (value: string) => void;
  onSaveMapName?: () => void;
  onCancelMapRename?: () => void;
  autoFocusRename?: boolean;
  alliances: InteractiveMapAlliance[];
  isPersonalMap: boolean;
  playerCentric?: boolean;
  showCanyonBeacons?: boolean;
  placedCanyonBeacons?: readonly string[];
  onPlaceCanyonBeacon?: (letter: string) => void;
  playerImageUrls?: Map<string, string>;
  showUnassignedCities?: boolean;
  allianceLimitReached: boolean;
  viewingAllianceTag: string | null;
  allianceRegionCounts: Map<string, number>;
  isSaving: boolean;
  isAllianceLoading: boolean;
  isAllianceError: boolean;
  hasAllianceData: boolean;
  allianceActionError: string | null;
  unassignedRegionsByLevel: UnassignedLevel[];
  highlightedUnassignedLevel: number | null;
  onSelectAlliance: (tag: string) => void;
  onAddAlliance: () => void;
  onBulkAddPlayers?: () => void;
  onImportAlliances?: () => void;
  onEditAlliance: (alliance: InteractiveMapAlliance) => void;
  onToggleUnassignedLevel: (level: number) => void;
  onRetryAlliances: () => void;
}

export function InteractiveMapSidebar({
  isMobileOpen,
  onCloseMobile,
  isCollapsed,
  isDesktopCollapsed,
  onToggleDesktop,
  personalMaps = [],
  selectedMapId = null,
  mapsLoading = false,
  onMapChange,
  onCreateMap,
  mapName,
  isRenamingMap = false,
  renameMapValue = '',
  renameMapBusy = false,
  renameMapError,
  onRenameMap,
  onRenameMapValueChange,
  onSaveMapName,
  onCancelMapRename,
  autoFocusRename = false,
  alliances,
  isPersonalMap,
  playerCentric = false,
  showCanyonBeacons = false,
  placedCanyonBeacons = [],
  onPlaceCanyonBeacon,
  playerImageUrls,
  showUnassignedCities = true,
  allianceLimitReached,
  viewingAllianceTag,
  allianceRegionCounts,
  isSaving,
  isAllianceLoading,
  isAllianceError,
  hasAllianceData,
  allianceActionError,
  unassignedRegionsByLevel,
  highlightedUnassignedLevel,
  onSelectAlliance,
  onAddAlliance,
  onBulkAddPlayers,
  onImportAlliances,
  onEditAlliance,
  onToggleUnassignedLevel,
  onRetryAlliances,
}: InteractiveMapSidebarProps) {
  const { t } = useTranslation();
  const mobileSidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isMobileOpen) return;

    const closeOnOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (mobileSidebarRef.current?.contains(target)) return;
      if (target.closest(
        '.map-mobile-sidebar-backdrop, [data-radix-popper-content-wrapper], [data-tour-ui="true"], [data-tour-walkthrough]',
      )) return;
      onCloseMobile();
    };

    document.addEventListener('pointerdown', closeOnOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointerDown);
  }, [isMobileOpen, onCloseMobile]);

  return (
    <>
      {isMobileOpen && (
        <button
          type="button"
          className="map-mobile-sidebar-backdrop"
          aria-label={t('common.actions.close')}
          onClick={onCloseMobile}
        />
      )}
      <aside
        ref={mobileSidebarRef}
        id="map-sidebar"
        className={`map-sidebar map-sidebar-left${isMobileOpen ? ' is-mobile-open' : ''}${isDesktopCollapsed ? ' is-desktop-collapsed' : ''}`}
        aria-label={t('pages.leadership.map.alliances')}
      >
      <button
        type="button"
        className={`map-desktop-sidebar-toggle${isCollapsed ? ' is-collapsed' : ''}`}
        data-tour="sidebar-toggle"
        aria-label={t(isCollapsed
          ? 'pages.leadership.map.expandSidebar'
          : 'pages.leadership.map.collapseSidebar')}
        aria-controls="map-sidebar"
        aria-expanded={!isCollapsed}
        title={t(isCollapsed
          ? 'pages.leadership.map.expandSidebar'
          : 'pages.leadership.map.collapseSidebar')}
        onClick={onToggleDesktop}
      >
        <ChevronLeft
          className={`map-sidebar-toggle-icon${isCollapsed ? ' is-collapsed' : ''}`}
          size={18}
          aria-hidden="true"
        />
      </button>
      <div className="map-sidebar-content">
        {onMapChange && onCreateMap && (
          <div className="personal-map-sidebar-map-controls">
            <PersonalMapSelector
              maps={personalMaps}
              selectedMapId={selectedMapId}
              mapsLoading={mapsLoading}
              onMapChange={(mapId) => {
                onCloseMobile();
                onMapChange(mapId);
              }}
            />
            <button
              type="button"
              className="button button-secondary language-selector-companion personal-map-create-map-button"
              data-tour="map-create"
              onClick={() => {
                onCloseMobile();
                onCreateMap();
              }}
              aria-label={t('personalMap.createMap')}
              title={t('personalMap.createMap')}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t('personalMap.createMap')}</span>
            </button>
          </div>
        )}
        {onRenameMap && (
          <div className="personal-map-sidebar-map-name">
            {isRenamingMap ? (
              <form
                className="personal-map-sidebar-rename-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  onSaveMapName?.();
                }}
              >
                <label className="sr-only" htmlFor="personal-map-sidebar-rename-name">
                  {t('personalMap.mapName')}
                </label>
                <input
                  id="personal-map-sidebar-rename-name"
                  className="personal-map-title-input"
                  autoFocus={autoFocusRename}
                  autoComplete="off"
                  maxLength={80}
                  required
                  value={renameMapValue}
                  disabled={renameMapBusy}
                  onChange={(event) => onRenameMapValueChange?.(event.currentTarget.value)}
                  aria-invalid={Boolean(renameMapError)}
                  aria-describedby={renameMapError ? 'personal-map-sidebar-rename-error' : undefined}
                />
                <button
                  type="submit"
                  className="personal-map-rename-button is-confirm"
                  disabled={renameMapBusy || !renameMapValue.trim()}
                  aria-label={t('common.actions.save')}
                  title={t('common.actions.save')}
                >
                  <Check size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="personal-map-rename-button is-cancel"
                  disabled={renameMapBusy}
                  onClick={onCancelMapRename}
                  aria-label={t('common.actions.cancel')}
                  title={t('common.actions.cancel')}
                >
                  <X size={16} aria-hidden="true" />
                </button>
                {renameMapError && (
                  <span
                    id="personal-map-sidebar-rename-error"
                    className="personal-map-rename-error"
                    role="alert"
                  >
                    {renameMapError}
                  </span>
                )}
              </form>
            ) : (
              <>
                <span className="personal-map-sidebar-map-name-text" title={mapName}>
                  <span className="personal-map-sidebar-map-name-label">
                    {t('personalMap.mapName')}:
                  </span>{' '}
                  {mapName}
                </span>
                <button
                  type="button"
                  className="personal-map-rename-button"
                  onClick={onRenameMap}
                  aria-label={t('personalMap.renameMap')}
                  title={t('personalMap.renameMap')}
                >
                  <Pencil size={14} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        )}
        {showCanyonBeacons && (
          <section aria-label="Canyon Clash beacons">
            <h3>Beacons</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {['A', 'B', 'C', 'D'].map((letter) => (
                <button
                  key={letter}
                  type="button"
                  className="button button-secondary"
                  aria-label={`Place beacon ${letter}`}
                  data-testid={`place-canyon-beacon-${letter.toLowerCase()}`}
                  disabled={placedCanyonBeacons.includes(letter)}
                  onClick={() => {
                    onPlaceCanyonBeacon?.(letter);
                    if (isMobileOpen) onCloseMobile();
                  }}
                >
                  {letter}
                </button>
              ))}
            </div>
          </section>
        )}
        <section data-tour="alliance-list">
          <h3>
            {playerCentric ? t('personalMap.players') : t('pages.leadership.map.alliances')}
            {isPersonalMap && (
              <div className="map-alliance-heading-actions">
                {onImportAlliances && (
                  <button
                    type="button"
                    className="map-alliance-add map-alliance-import-action"
                    data-tour="alliance-import"
                    disabled={isSaving}
                    onClick={onImportAlliances}
                    title={playerCentric ? t('personalMap.importPlayers') : t('personalMap.importAlliances')}
                    aria-label={playerCentric ? t('personalMap.importPlayers') : t('personalMap.importAlliances')}
                  >
                    <Import size={14} aria-hidden="true" />
                  </button>
                )}
                {playerCentric && onBulkAddPlayers && (
                  <button
                    type="button"
                    className="map-alliance-add"
                    disabled={isSaving || allianceLimitReached}
                    onClick={onBulkAddPlayers}
                    title={allianceLimitReached
                      ? t('personalMap.playerLimitReached')
                      : t('personalMap.bulkPlayersDialog.title')}
                    aria-label={t('personalMap.bulkPlayersDialog.title')}
                  >
                    <Images size={14} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="map-alliance-add"
                  data-tour="alliance-add"
                  disabled={isSaving || allianceLimitReached}
                  onClick={onAddAlliance}
                  title={allianceLimitReached
                    ? t('personalMap.allianceLimit')
                    : playerCentric ? t('personalMap.addPlayer') : t('personalMap.addAlliance')}
                  aria-label={playerCentric ? t('personalMap.addPlayer') : t('personalMap.addAlliance')}
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </h3>
          <div className={`map-alliance-list${playerCentric ? ' map-player-list' : ''}`}>
            {alliances.map((alliance) => (
              <div
                className={`map-personal-alliance-row${playerCentric ? ' map-player-row' : ''}${viewingAllianceTag === alliance.tag ? ' selected' : ''}`}
                key={alliance.id}
              >
                <button
                  type="button"
                  className={`map-list-row map-alliance-row${playerCentric ? ' map-player-card' : ''}`}
                  aria-label={alliance.name}
                  aria-pressed={viewingAllianceTag === alliance.tag}
                  onClick={() => onSelectAlliance(alliance.tag)}
                >
                  {playerCentric ? (
                    playerImageUrls?.get(alliance.tag) ? (
                      <img
                        className="map-player-sidebar-image"
                        src={playerImageUrls.get(alliance.tag)}
                        alt={t('personalMap.bulkPlayersDialog.playerPictureAlt', { name: alliance.name })}
                      />
                    ) : (
                      <span className="map-player-sidebar-placeholder" aria-hidden="true">
                        <UserRound size={18} />
                      </span>
                    )
                  ) : (
                    <span className="map-color-dot" style={{ background: alliance.color }} />
                  )}
                  {(!playerCentric || alliance.name.trim()) && (
                    <span className="map-alliance-details">
                      {!isPersonalMap && <span className="map-alliance-tag">{alliance.tag}</span>}
                      <span className="map-alliance-name" title={alliance.name}>{alliance.name}</span>
                    </span>
                  )}
                  {!playerCentric && (
                    <span className="map-region-count">
                      {allianceRegionCounts.get(alliance.tag) ?? 0}
                    </span>
                  )}
                </button>
                {isPersonalMap && (
                  <div className={`map-alliance-row-actions${playerCentric ? ' map-player-edit-overlay' : ''}`}>
                    <button
                      type="button"
                      className="personal-map-icon-button"
                      data-tour="alliance-edit"
                      aria-label={t('personalMap.editAlliance', { name: alliance.name })}
                      title={t('common.actions.edit')}
                      disabled={isSaving}
                      onClick={() => onEditAlliance(alliance)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          {isPersonalMap && !isAllianceLoading && !isAllianceError && alliances.length === 0 && (
            <div className="map-alliance-empty" data-testid="map-alliance-empty">
              <p>{t('personalMap.emptyAlliancePrompt')}</p>
              <button
                type="button"
                className="map-alliance-add map-alliance-empty-action"
                disabled={isSaving || allianceLimitReached}
                onClick={onAddAlliance}
              >
                <Plus size={14} aria-hidden="true" />
                {playerCentric ? t('personalMap.addPlayer') : t('personalMap.addAlliance')}
              </button>
            </div>
          )}
          {isAllianceLoading && <p className="map-assignment-message">{t('common.status.loadingEllipsis')}</p>}
          {isAllianceError && !hasAllianceData && (
            <div className="map-assignment-message map-assignment-error">
              <p>{t('components.dashboard.alliancesFailed')}</p>
              <button type="button" onClick={onRetryAlliances}>{t('common.actions.retry')}</button>
            </div>
          )}
          {isPersonalMap && allianceActionError && (
            <p className="personal-map-form-error" role="alert">{allianceActionError}</p>
          )}
          {isPersonalMap && allianceLimitReached && (
            <p className="map-assignment-message">
              {t(playerCentric ? 'personalMap.playerLimit' : 'personalMap.allianceLimit')}
            </p>
          )}
        </section>
        {showUnassignedCities && (
          <section>
            <h3>{t('pages.leadership.map.unassigned')} {t('pages.leadership.map.cities')}</h3>
            <div data-tour="unassigned-levels">
              {unassignedRegionsByLevel.map(({ level, count }) => (
                <button
                  type="button"
                  className={`map-level-unassigned-row${highlightedUnassignedLevel === level ? ' selected' : ''}`}
                  key={level}
                  aria-pressed={highlightedUnassignedLevel === level}
                  onClick={() => onToggleUnassignedLevel(level)}
                >
                  <span>
                    {t('pages.leadership.map.level')} {level} {t('pages.leadership.map.cities')}
                  </span>
                  <span className="map-region-count">{count}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      </aside>
    </>
  );
}

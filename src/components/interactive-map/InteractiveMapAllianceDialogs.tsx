import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { AllianceColorWheel } from '@/components/AllianceColorWheel';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MapAssignmentStage } from '@/lib/mapAssignments';
import {
  MAX_PERSONAL_ALLIANCE_NAME_LENGTH,
  MAX_PERSONAL_ALLIANCE_TAG_LENGTH,
} from '@/lib/personalMapValidation';

const ALLIANCE_WALKTHROUGH_STEPS = ['tag', 'name', 'color', 'save'] as const;

export interface InteractiveMapAllianceDialogProps {
  open: boolean;
  isEditing: boolean;
  tag: string;
  name: string;
  color: string;
  existingColors?: string[];
  error: string | null;
  busy: boolean;
  onDelete: () => void;
  onOpenChange: (open: boolean) => void;
  onTagChange: (tag: string) => void;
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  onSave: () => void;
  tutorialWalkthrough?: boolean;
}

export function InteractiveMapAllianceDialog({
  open,
  isEditing,
  tag,
  name,
  color,
  existingColors = [],
  error,
  busy,
  onDelete,
  onOpenChange,
  onTagChange,
  onNameChange,
  onColorChange,
  onSave,
  tutorialWalkthrough = false,
}: InteractiveMapAllianceDialogProps) {
  const { t } = useTranslation();
  const [walkthroughVisible, setWalkthroughVisible] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const showWalkthrough = tutorialWalkthrough && walkthroughVisible;

  useEffect(() => {
    if (open && tutorialWalkthrough) {
      setWalkthroughVisible(true);
      setWalkthroughStep(0);
    } else {
      setWalkthroughVisible(false);
      setWalkthroughStep(0);
    }
  }, [open, tutorialWalkthrough]);

  useEffect(() => {
    if (!showWalkthrough) return;
    const field = document.querySelector<HTMLElement>(
      `[data-tour-walkthrough="alliance-add"] [data-tour-alliance-field="${ALLIANCE_WALKTHROUGH_STEPS[walkthroughStep]}"]`,
    );
    if (!field || typeof field.scrollIntoView !== 'function') return;
    field.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [showWalkthrough, walkthroughStep]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent
          className="personal-map-dialog personal-map-alliance-dialog"
          data-tour-walkthrough={tutorialWalkthrough ? 'alliance-add' : undefined}
        >
          <DialogHeader>
            <DialogTitle className="personal-map-alliance-dialog__title">
              {isEditing ? t('personalMap.editAllianceTitle') : t('personalMap.addAllianceTitle')}
            </DialogTitle>
            <DialogDescription className="personal-map-alliance-dialog__description">
              {t(isEditing
                ? 'personalMap.allianceEditDescription'
                : 'personalMap.allianceAddDescription')}
            </DialogDescription>
          </DialogHeader>
          {showWalkthrough && (
            <section
              className="personal-map-alliance-walkthrough"
              aria-live="polite"
              aria-label={t('mapTutorial.addAllianceGuide.label')}
            >
              <p className="personal-map-alliance-walkthrough__progress">
                {t('mapTutorial.addAllianceGuide.progress', {
                  current: walkthroughStep + 1,
                  total: ALLIANCE_WALKTHROUGH_STEPS.length,
                })}
              </p>
              <h3>
                {t(`mapTutorial.addAllianceGuide.steps.${ALLIANCE_WALKTHROUGH_STEPS[walkthroughStep]}.title`)}
              </h3>
              <p>
                {t(`mapTutorial.addAllianceGuide.steps.${ALLIANCE_WALKTHROUGH_STEPS[walkthroughStep]}.body`, {
                  tagMax: MAX_PERSONAL_ALLIANCE_TAG_LENGTH,
                  nameMax: MAX_PERSONAL_ALLIANCE_NAME_LENGTH,
                })}
              </p>
              <div className="personal-map-alliance-walkthrough__actions">
                {walkthroughStep > 0 && (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setWalkthroughStep((step) => step - 1)}
                  >
                    {t('mapTutorial.addAllianceGuide.back')}
                  </button>
                )}
                {walkthroughStep < ALLIANCE_WALKTHROUGH_STEPS.length - 1 ? (
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => setWalkthroughStep((step) => step + 1)}
                  >
                    {t('mapTutorial.addAllianceGuide.next')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => setWalkthroughVisible(false)}
                  >
                    {t('mapTutorial.addAllianceGuide.done')}
                  </button>
                )}
              </div>
            </section>
          )}
          <div
            className={`personal-map-alliance-dialog__fields${isEditing ? ' personal-map-alliance-dialog__fields--editing' : ''}`}
          >
            <label
              className={`personal-map-field${showWalkthrough && walkthroughStep === 0 ? ' is-tour-highlighted' : ''}`}
              data-tour-alliance-field="tag"
            >
              <span>{t('personalMap.allianceTag')}</span>
              <input
                type="text"
                maxLength={MAX_PERSONAL_ALLIANCE_TAG_LENGTH}
                required
                value={tag}
                onChange={(event) => onTagChange(event.currentTarget.value)}
                disabled={busy}
              />
            </label>
            <label
              className={`personal-map-field${showWalkthrough && walkthroughStep === 1 ? ' is-tour-highlighted' : ''}`}
              data-tour-alliance-field="name"
            >
              <span>{t('personalMap.allianceNameOptional')}</span>
              <input
                type="text"
                maxLength={MAX_PERSONAL_ALLIANCE_NAME_LENGTH}
                value={name}
                onChange={(event) => onNameChange(event.currentTarget.value)}
                disabled={busy}
              />
            </label>
            <div
              className={`personal-map-field${showWalkthrough && walkthroughStep === 2 ? ' is-tour-highlighted' : ''}`}
              data-tour-alliance-field="color"
            >
              <span>{t('personalMap.allianceColor')}</span>
              <AllianceColorWheel
                color={color}
                existingColors={existingColors}
                disabled={busy}
                randomizeOnMount={!isEditing}
                onChange={onColorChange}
              />
            </div>
          </div>
          {error && <p className="personal-map-form-error" role="alert">{error}</p>}
          <DialogFooter className="personal-map-alliance-dialog__footer">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              {t('common.actions.cancel')}
            </button>
            <button
              type="button"
              className="button button-primary"
              data-tour-alliance-field="save"
              data-tour-highlighted={showWalkthrough && walkthroughStep === 3 ? 'true' : undefined}
              onClick={onSave}
              disabled={busy}
            >
              {busy ? t('common.actions.saving') : t('common.actions.save')}
            </button>
          </DialogFooter>
          {isEditing && (
            <section className="personal-map-delete-warning">
              <div className="personal-map-delete-warning__content">
                <div className="personal-map-delete-warning__heading">
                  <AlertTriangle className="personal-map-delete-warning__icon" size={18} aria-hidden="true" />
                  <strong>{t('personalMap.deleteAllianceWarningTitle')}</strong>
                </div>
                <p>{t('personalMap.deleteAllianceWarning')}</p>
              </div>
              <button
                type="button"
                className="button button-danger"
                onClick={onDelete}
                disabled={busy}
              >
                {t('common.actions.remove')}
              </button>
            </section>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

export interface InteractiveMapAllianceDeleteConfirmationProps {
  open: boolean;
  allianceName: string;
  assignedRegionCount: number;
  playerCentric?: boolean;
  error: string | null;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function InteractiveMapAllianceDeleteConfirmation({
  open,
  allianceName,
  assignedRegionCount,
  playerCentric = false,
  error,
  busy,
  onOpenChange,
  onConfirm,
}: InteractiveMapAllianceDeleteConfirmationProps) {
  const { t } = useTranslation();

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className="personal-map-dialog personal-map-delete-confirm"
        onOverlayClick={() => {
          if (!busy) onOpenChange(false);
        }}
      >
        <AlertDialogHeader className="personal-map-delete-confirm__header">
          <AlertDialogTitle className="personal-map-delete-confirm__title">
            {playerCentric
              ? t('personalMap.deletePlayerConfirmTitle', {
                name: allianceName.trim() || t('personalMap.deletePlayerFallbackName'),
              })
              : t('personalMap.deleteAllianceConfirmTitle', { name: allianceName })}
          </AlertDialogTitle>
          <AlertDialogDescription className="personal-map-delete-confirm__description">
            {playerCentric
              ? t('personalMap.deletePlayerConfirm', { locationCount: assignedRegionCount })
              : t('personalMap.deleteAllianceConfirm', { regionCount: assignedRegionCount })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="personal-map-form-error" role="alert">{error}</p>}
        <AlertDialogFooter className="personal-map-delete-confirm__footer">
          <AlertDialogCancel className="button button-secondary" disabled={busy}>
            {t('common.actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            className="button button-danger"
            disabled={busy}
            onSelect={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {busy
              ? t('common.actions.saving')
              : playerCentric
                ? t('personalMap.deletePlayerAction')
                : t('common.actions.remove')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export interface InteractiveMapAllianceDetailsDialogProps {
  open: boolean;
  title: string;
  stage: MapAssignmentStage;
  showFinalModeNote?: boolean;
  regions: { id: string; label: string; buff?: string }[];
  buffTotals: { type: string; percent: number }[];
  onOpenChange: (open: boolean) => void;
}

export function InteractiveMapAllianceDetailsDialog({
  open,
  title,
  stage,
  showFinalModeNote = stage === 'final',
  regions,
  buffTotals,
  onOpenChange,
}: InteractiveMapAllianceDetailsDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent className="map-alliance-details-dialog">
          <DialogHeader>
            <DialogTitle className="map-alliance-details-dialog__title">{title}</DialogTitle>
            <DialogDescription className="map-alliance-details-dialog__description">
              {t('pages.leadership.map.regionCount', { count: regions.length })}
            </DialogDescription>
            {showFinalModeNote && (
              <DialogDescription className="map-alliance-details-dialog__description">
                {t('pages.leadership.map.finalModeNote')}
              </DialogDescription>
            )}
          </DialogHeader>
          {regions.length ? (
            <ul className="map-alliance-region-list">
              {regions.map((region) => (
                <li key={region.id}>
                  <span>{region.label}</span>
                  {region.buff && <span className="map-alliance-region-buff">{region.buff}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="map-alliance-region-empty">
              {t('pages.leadership.map.noAssignedRegions')}
            </p>
          )}
          {buffTotals.length > 0 && (
            <section
              className="map-alliance-buff-totals"
              aria-label={t('pages.leadership.map.captureBuffs.total')}
            >
              <h3>{t('pages.leadership.map.captureBuffs.total')}</h3>
              <ul>
                {buffTotals.map(({ type, percent }) => (
                  <li key={type}>
                    {t(`pages.leadership.map.captureBuffs.${type}`, { percent })}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

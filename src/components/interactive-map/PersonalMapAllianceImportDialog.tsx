import { useEffect, useMemo, useRef, useState } from 'react';
import { LoaderCircle, Map as MapIcon, UsersRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getPersonalMap } from '@/lib/personalMapApi';
import type {
  PersonalMapAlliance,
  PersonalMapAllianceInput,
  PersonalMapData,
  PersonalMapSummary,
} from '@/lib/personalMapApi';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  normalizePersonalAllianceName,
  normalizePersonalAllianceTag,
} from '@/lib/personalMapValidation';

interface PersonalMapAllianceImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  personalMaps: PersonalMapSummary[];
  currentMapId: string | null;
  currentAlliances: PersonalMapAlliance[];
  onImportAlliance: (alliance: PersonalMapAllianceInput) => Promise<void>;
}

function isDuplicateAlliance(
  alliance: PersonalMapAlliance,
  currentAlliances: PersonalMapAlliance[],
): boolean {
  const tag = normalizePersonalAllianceTag(alliance.tag);
  const name = normalizePersonalAllianceName(alliance.name).toLowerCase();
  return currentAlliances.some((current) =>
    normalizePersonalAllianceTag(current.tag) === tag
    || (
      name.length > 0
      && normalizePersonalAllianceName(current.name).toLowerCase() === name
    ));
}

export function PersonalMapAllianceImportDialog({
  open,
  onOpenChange,
  personalMaps,
  currentMapId,
  currentAlliances,
  onImportAlliance,
}: PersonalMapAllianceImportDialogProps) {
  const { t } = useTranslation();
  const [sourceMapId, setSourceMapId] = useState('');
  const [sourceAlliances, setSourceAlliances] = useState<PersonalMapAlliance[]>([]);
  const [selectedAllianceIds, setSelectedAllianceIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const currentAlliancesRef = useRef(currentAlliances);
  const sourceAllianceCacheRef = useRef(new Map<string, Promise<PersonalMapAlliance[]>>());
  const sourceMaps = useMemo(
    () => personalMaps.filter((map) => map.id !== currentMapId),
    [currentMapId, personalMaps],
  );
  const remainingSlots = Math.max(0, MAX_PERSONAL_MAP_ALLIANCES - currentAlliances.length);
  const remainingSlotsRef = useRef(remainingSlots);

  useEffect(() => {
    if (!open) return;
    setSourceMapId((selectedMapId) => (
      sourceMaps.some(({ id }) => id === selectedMapId)
        ? selectedMapId
        : sourceMaps[0]?.id ?? ''
    ));
  }, [open, sourceMaps]);

  useEffect(() => {
    currentAlliancesRef.current = currentAlliances;
  }, [currentAlliances]);

  useEffect(() => {
    remainingSlotsRef.current = remainingSlots;
  }, [remainingSlots]);

  useEffect(() => {
    if (!open || !sourceMapId || sourceMapId === currentMapId) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSourceAlliances([]);
    setSelectedAllianceIds([]);

    let alliancesPromise = sourceAllianceCacheRef.current.get(sourceMapId);
    if (!alliancesPromise) {
      alliancesPromise = getPersonalMap(sourceMapId)
        .then((map: PersonalMapData) => map.alliances)
        .catch((loadError: unknown) => {
          sourceAllianceCacheRef.current.delete(sourceMapId);
          throw loadError;
        });
      sourceAllianceCacheRef.current.set(sourceMapId, alliancesPromise);
    }

    void alliancesPromise
      .then((alliances) => {
        if (!active) return;
        const importable = alliances.filter((alliance) =>
          !isDuplicateAlliance(alliance, currentAlliancesRef.current));
        setSourceAlliances(alliances);
        setSelectedAllianceIds(importable.slice(0, remainingSlotsRef.current).map(({ id }) => id));
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error('Unable to load alliances from the selected personal map.', loadError);
        setError(t('personalMap.importAlliancesLoadFailed'));
        toast.error(t('personalMap.importAlliancesLoadFailed'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentMapId, open, retryCount, sourceMapId, t]);

  useEffect(() => {
    if (open) return;
    setSourceMapId('');
    setSourceAlliances([]);
    setSelectedAllianceIds([]);
    setLoading(false);
    setError(null);
    setRetryCount(0);
  }, [open]);

  const importSelectedAlliances = async () => {
    if (busy) return;
    const selected = sourceAlliances.filter(({ id }) => selectedAllianceIds.includes(id));
    if (selected.length === 0) return;
    setBusy(true);
    setError(null);
    let importedCount = 0;
    try {
      for (const alliance of selected) {
        await onImportAlliance({
          tag: alliance.tag,
          name: alliance.name,
          color: alliance.color,
        });
        importedCount += 1;
      }
      toast.success(t('personalMap.importAlliancesSuccess', {
        count: importedCount,
        unit: importedCount === 1 ? 'alliance' : 'alliances',
      }));
      onOpenChange(false);
    } catch {
      const message = t('personalMap.importAlliancesFailed');
      const importedIds = new Set(selected.slice(0, importedCount).map(({ id }) => id));
      setSelectedAllianceIds((current) => current.filter((id) => !importedIds.has(id)));
      const failureMessage = importedCount > 0
        ? t('personalMap.importAlliancesPartialFailed', {
          imported: importedCount,
          total: selected.length,
          error: message,
        })
        : message;
      setError(null);
      toast.error(failureMessage);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!busy) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="personal-map-dialog personal-map-alliance-import-dialog">
        <DialogHeader>
          <DialogTitle>{t('personalMap.importAlliancesTitle')}</DialogTitle>
          <DialogDescription>{t('personalMap.importAlliancesDescription')}</DialogDescription>
        </DialogHeader>
        <div className="personal-map-alliance-import-source">
          <span>{t('personalMap.importAlliancesSourceMap')}</span>
          {sourceMaps.length > 0 ? (
            <div className="personal-map-alliance-source-pills" role="group" aria-label={t('personalMap.importAlliancesSourceMap')}>
              {sourceMaps.map((map) => (
                <button
                  key={map.id}
                  type="button"
                  className={`personal-map-alliance-source-pill${sourceMapId === map.id ? ' is-selected' : ''}`}
                  aria-pressed={sourceMapId === map.id}
                  disabled={busy}
                  onClick={() => {
                    if (sourceMapId === map.id) return;
                    setSourceMapId(map.id);
                    setSourceAlliances([]);
                    setSelectedAllianceIds([]);
                    setLoading(false);
                    setError(null);
                  }}
                >
                  {map.mapName}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {error && (
          <div className="personal-map-alliance-import-error" role="alert">
            <p>{error}</p>
            {sourceMapId && (
              <button
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => setRetryCount((count) => count + 1)}
              >
                {t('common.actions.retry')}
              </button>
            )}
          </div>
        )}
        {sourceMapId && !loading && sourceAlliances.length > 0 && (
          <p className="personal-map-alliance-import-capacity" aria-live="polite">
            {t('personalMap.importAlliancesCapacity', { count: remainingSlots })}
          </p>
        )}
        <fieldset
          className={`personal-map-alliance-import-list${sourceAlliances.length > 0 && sourceAlliances.length < 5 ? ' has-fewer-than-five' : ''}`}
          disabled={busy || loading}
          aria-label={t('personalMap.importAlliancesListLabel')}
        >
          <legend>{t('personalMap.importAlliancesListLabel')}</legend>
          {loading ? (
            <div className="personal-map-alliance-import-loading" role="status">
              <span className="personal-map-alliance-import-loading-icon" aria-hidden="true">
                <LoaderCircle size={25} className="personal-map-alliance-import-spinner" />
              </span>
              <span>{t('personalMap.importAlliancesLoading')}</span>
              <span className="personal-map-alliance-import-skeleton" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
          ) : sourceAlliances.length === 0 ? (
            <div className="personal-map-alliance-import-empty">
              <span className="personal-map-alliance-import-empty-icon" aria-hidden="true">
                {sourceMapId ? <UsersRound size={23} /> : <MapIcon size={23} />}
              </span>
              <span className="personal-map-alliance-import-empty-title">
                {error
                  ? t('personalMap.importAlliancesLoadFailed')
                  : sourceMapId
                    ? t('personalMap.importAlliancesEmpty')
                    : sourceMaps.length === 0
                      ? t('personalMap.importAlliancesNoSourceMaps')
                      : t('personalMap.importAlliancesChooseMap')}
              </span>
              {!error && !sourceMapId && sourceMaps.length > 0 && (
                <span className="personal-map-alliance-import-empty-hint">
                  {t('personalMap.importAlliancesChooseMapHint')}
                </span>
              )}
            </div>
          ) : (
            sourceAlliances.map((alliance) => {
              const checked = selectedAllianceIds.includes(alliance.id);
              const duplicate = isDuplicateAlliance(alliance, currentAlliances);
              const atCapacity = selectedAllianceIds.length >= remainingSlots;
              return (
                <label
                  className={`personal-map-alliance-import-item${duplicate ? ' is-duplicate' : ''}`}
                  key={alliance.id}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy || duplicate || (!checked && atCapacity)}
                    onChange={(event) => {
                      const selected = event.currentTarget.checked;
                      setSelectedAllianceIds((current) => selected
                        ? current.length < remainingSlots ? [...current, alliance.id] : current
                        : current.filter((id) => id !== alliance.id));
                      setError(null);
                    }}
                  />
                  <span className="personal-map-alliance-import-color" style={{ backgroundColor: alliance.color }} />
                  <span className="personal-map-alliance-import-name">
                    <strong>{alliance.tag}</strong>
                    {alliance.name && <span>{alliance.name}</span>}
                  </span>
                  {duplicate && (
                    <span className="personal-map-alliance-import-duplicate">
                      {t('personalMap.importAlliancesAlreadyExists')}
                    </span>
                  )}
                </label>
              );
            })
          )}
        </fieldset>
        <DialogFooter className="personal-map-alliance-import-footer">
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {t('common.actions.cancel')}
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={busy || loading || selectedAllianceIds.length === 0}
            onClick={() => { void importSelectedAlliances(); }}
          >
            {busy
              ? t('common.actions.saving')
              : t('personalMap.importAlliancesButton', { count: selectedAllianceIds.length })}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

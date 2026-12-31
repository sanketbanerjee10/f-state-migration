import { useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { ImagePlus, UploadCloud, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  MAX_PERSONAL_ALLIANCE_NAME_LENGTH,
  normalizePersonalAllianceName,
} from '@/lib/personalMapValidation';

export interface InteractiveMapPlayerDialogProps {
  open: boolean;
  isEditing: boolean;
  name: string;
  existingImageUrl?: string | null;
  error: string | null;
  busy: boolean;
  onDelete: () => void;
  onOpenChange: (open: boolean) => void;
  onNameChange: (name: string) => void;
  onImageChange: (image: File | null) => void;
  onImageRemove: () => void;
  onSave: () => void;
}

export function InteractiveMapPlayerDialog({
  open,
  isEditing,
  name,
  existingImageUrl,
  error,
  busy,
  onDelete,
  onOpenChange,
  onNameChange,
  onImageChange,
  onImageRemove,
  onSave,
}: InteractiveMapPlayerDialogProps) {
  const { t } = useTranslation();
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'image/*': [] },
    maxFiles: 1,
    disabled: busy,
    onDropAccepted: ([image]) => {
      if (!image) return;
      setSelectedImageUrl(URL.createObjectURL(image));
      onImageChange(image);
    },
  });

  useEffect(() => {
    if (!open) {
      setSelectedImageUrl(null);
    }
  }, [open]);

  useEffect(() => {
    if (!selectedImageUrl) return;
    return () => URL.revokeObjectURL(selectedImageUrl);
  }, [selectedImageUrl]);

  const previewUrl = selectedImageUrl ?? existingImageUrl ?? null;
  const clearSelectedImage = () => {
    setSelectedImageUrl(null);
    onImageChange(null);
    onImageRemove();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent className="personal-map-dialog personal-map-alliance-dialog">
          <DialogHeader>
            <DialogTitle className="personal-map-alliance-dialog__title">
              {t(isEditing ? 'personalMap.playerDialog.editTitle' : 'personalMap.playerDialog.addTitle')}
            </DialogTitle>
            <DialogDescription className="personal-map-alliance-dialog__description">
              {isEditing
                ? t('personalMap.playerDialog.editDescription')
                : t('personalMap.playerDialog.addDescription')}
            </DialogDescription>
          </DialogHeader>
          <div
            className={`personal-map-alliance-dialog__fields${isEditing ? ' personal-map-alliance-dialog__fields--editing' : ''}`}
          >
            <label className="personal-map-field">
              <span>{t('personalMap.playerDialog.name')}</span>
              <input
                type="text"
                maxLength={MAX_PERSONAL_ALLIANCE_NAME_LENGTH}
                value={name}
                onChange={(event) => onNameChange(event.currentTarget.value)}
                disabled={busy}
              />
            </label>
            <div className="personal-map-field">
              <div className="map-player-image-heading">
                <span>{t('personalMap.playerDialog.image')}</span>
                {previewUrl && (
                  <button
                    type="button"
                    className="map-player-image-remove"
                    onClick={(event) => {
                      event.stopPropagation();
                      clearSelectedImage();
                    }}
                    disabled={busy}
                  >
                    <X size={14} aria-hidden="true" />
                    {t('personalMap.playerDialog.removeImage')}
                  </button>
                )}
              </div>
              <div
                {...getRootProps({
                  className: `map-player-image-dropzone${isDragActive ? ' is-dragging' : ''}${previewUrl ? ' has-preview' : ''}`,
                })}
              >
                <input {...getInputProps()} />
                {previewUrl ? (
                  <div className="map-player-image-preview-wrap">
                    <img
                      className="map-player-image-preview"
                      src={previewUrl}
                      alt={name || t('personalMap.playerDialog.playerImageAlt')}
                    />
                    <div className="map-player-image-preview-overlay">
                      <UploadCloud size={18} aria-hidden="true" />
                      <span>{t('personalMap.playerDialog.changePicture')}</span>
                    </div>
                  </div>
                ) : (
                  <div className="map-player-image-empty">
                    <span className="map-player-image-empty-icon">
                      <ImagePlus size={26} aria-hidden="true" />
                    </span>
                    <strong>
                      {t(isDragActive
                        ? 'personalMap.playerDialog.dropPicture'
                        : 'personalMap.playerDialog.uploadPicture')}
                    </strong>
                    <span>{t('personalMap.playerDialog.browseImage')}</span>
                  </div>
                )}
                {previewUrl && (
                  <span className="map-player-image-drop-hint">
                    {t('personalMap.playerDialog.replacePicture')}
                  </span>
                )}
              </div>
            </div>
          </div>
          {error && <p className="personal-map-form-error" role="alert">{error}</p>}
          <DialogFooter className="personal-map-alliance-dialog__footer">
            {isEditing && (
              <button
                type="button"
                className="button button-danger personal-map-player-delete-button"
                onClick={onDelete}
                disabled={busy}
              >
                {t('personalMap.deletePlayerAction')}
              </button>
            )}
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
              onClick={onSave}
              disabled={busy}
            >
              {busy ? t('common.actions.saving') : t('personalMap.save')}
            </button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

export interface InteractiveMapBulkPlayersDialogProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  remainingSlots: number;
  onOpenChange: (open: boolean) => void;
  onAdd: (files: File[]) => Promise<void>;
}

function getBulkPlayerName(file: File, index: number, defaultName: (number: number) => string) {
  const fileName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
  const name = normalizePersonalAllianceName(fileName).slice(0, MAX_PERSONAL_ALLIANCE_NAME_LENGTH);
  return name || defaultName(index + 1);
}

export function InteractiveMapBulkPlayersDialog({
  open,
  busy,
  error,
  remainingSlots,
  onOpenChange,
  onAdd,
}: InteractiveMapBulkPlayersDialogProps) {
  const { t } = useTranslation();
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Map<File, string>>(new Map());
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'image/*': [] },
    maxFiles: Math.max(remainingSlots - files.length, 1),
    disabled: busy || remainingSlots <= files.length,
    onDropAccepted: (acceptedFiles) => {
      setFiles((current) => [...current, ...acceptedFiles]);
      setSelectionError(null);
    },
    onDropRejected: () => {
      setSelectionError(
        t('personalMap.bulkPlayersDialog.selectionError', { count: remainingSlots }),
      );
    },
  });

  useEffect(() => {
    const previews = new Map(files.map((file) => [file, URL.createObjectURL(file)]));
    setPreviewUrls(previews);

    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [files]);

  useEffect(() => {
    if (!open) {
      setFiles([]);
      setSelectionError(null);
    }
  }, [open]);

  const removeFile = (fileToRemove: File) => {
    setFiles((current) => current.filter((file) => file !== fileToRemove));
    setSelectionError(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent className="personal-map-dialog personal-map-alliance-dialog">
          <DialogHeader>
            <DialogTitle className="personal-map-alliance-dialog__title">
              {t('personalMap.bulkPlayersDialog.title')}
            </DialogTitle>
            <DialogDescription className="personal-map-alliance-dialog__description">
              {t('personalMap.bulkPlayersDialog.description', { count: remainingSlots })}
            </DialogDescription>
          </DialogHeader>
          <div
            {...getRootProps({
              className: `map-player-image-dropzone${isDragActive ? ' is-dragging' : ''}`,
            })}
          >
            <input {...getInputProps()} />
            <div className="map-player-image-empty">
              <span className="map-player-image-empty-icon">
                <ImagePlus size={26} aria-hidden="true" />
              </span>
              <strong>
                {t(isDragActive
                  ? 'personalMap.bulkPlayersDialog.dropPictures'
                  : 'personalMap.bulkPlayersDialog.choosePictures')}
              </strong>
              <span>{t('personalMap.bulkPlayersDialog.browseImages')}</span>
            </div>
          </div>
          {files.length > 0 && (
            <ul
              className="map-player-bulk-file-list"
              aria-label={t('personalMap.bulkPlayersDialog.selectedPictures')}
            >
              {files.map((file, index) => {
                const playerName = getBulkPlayerName(
                  file,
                  index,
                  (number) => t('personalMap.playerDialog.defaultPlayerName', { number }),
                );
                const previewUrl = previewUrls.get(file);
                return (
                  <li key={`${file.name}-${index}`}>
                    <div className="map-player-bulk-file-info">
                      {previewUrl && (
                        <img
                          className="map-player-sidebar-image"
                          src={previewUrl}
                          alt={t('personalMap.bulkPlayersDialog.playerPictureAlt', { name: playerName })}
                        />
                      )}
                      <span className="map-alliance-name" title={playerName}>
                        {playerName}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="personal-map-icon-button"
                      aria-label={t('personalMap.bulkPlayersDialog.removePlayer', { name: playerName })}
                      onClick={() => removeFile(file)}
                      disabled={busy}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {(selectionError || error) && (
            <p className="personal-map-form-error" role="alert">{selectionError ?? error}</p>
          )}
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
              onClick={() => {
                const selectedFiles = files;
                void onAdd(selectedFiles).finally(() => setFiles([]));
              }}
              disabled={busy || files.length === 0 || files.length > remainingSlots}
            >
              {busy
                ? t('personalMap.bulkPlayersDialog.adding')
                : t('personalMap.bulkPlayersDialog.addAction', { count: files.length })}
            </button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

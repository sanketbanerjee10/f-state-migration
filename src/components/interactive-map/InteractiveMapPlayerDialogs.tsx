import { useEffect, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { AlertTriangle, ImagePlus, UploadCloud, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MAX_PERSONAL_ALLIANCE_NAME_LENGTH } from '@/lib/personalMapValidation';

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
              {isEditing ? 'Edit player' : 'Add player'}
            </DialogTitle>
            <DialogDescription className="personal-map-alliance-dialog__description">
              {isEditing
                ? 'Update this player name or image.'
                : 'Add a player name and image.'}
            </DialogDescription>
          </DialogHeader>
          <div
            className={`personal-map-alliance-dialog__fields${isEditing ? ' personal-map-alliance-dialog__fields--editing' : ''}`}
          >
            <label className="personal-map-field">
              <span>Player name</span>
              <input
                type="text"
                maxLength={MAX_PERSONAL_ALLIANCE_NAME_LENGTH}
                required
                value={name}
                onChange={(event) => onNameChange(event.currentTarget.value)}
                disabled={busy}
              />
            </label>
            <div className="personal-map-field">
              <span>Player image</span>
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
                      alt={name || 'Player'}
                    />
                    <div className="map-player-image-preview-overlay">
                      <UploadCloud size={18} aria-hidden="true" />
                      <span>Change picture</span>
                    </div>
                  </div>
                ) : (
                  <div className="map-player-image-empty">
                    <span className="map-player-image-empty-icon">
                      <ImagePlus size={26} aria-hidden="true" />
                    </span>
                    <strong>{isDragActive ? 'Drop picture here' : 'Upload player picture'}</strong>
                    <span>Click to browse or drag and drop an image</span>
                  </div>
                )}
                {previewUrl && (
                  <span className="map-player-image-drop-hint">Click or drop to replace</span>
                )}
              </div>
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
                  Remove image
                </button>
              )}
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
              Cancel
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={onSave}
              disabled={busy}
            >
              {busy ? 'Saving...' : 'Save'}
            </button>
          </DialogFooter>
          {isEditing && (
            <section className="personal-map-delete-warning">
              <div className="personal-map-delete-warning__content">
                <div className="personal-map-delete-warning__heading">
                  <AlertTriangle className="personal-map-delete-warning__icon" size={18} aria-hidden="true" />
                  <strong>Remove player</strong>
                </div>
                <p>Removing this player will also remove their assignments.</p>
              </div>
              <button
                type="button"
                className="button button-danger"
                onClick={onDelete}
                disabled={busy}
              >
                Remove
              </button>
            </section>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

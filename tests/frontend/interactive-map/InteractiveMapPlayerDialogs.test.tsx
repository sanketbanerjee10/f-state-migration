// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import en from '@/i18n/locales/en.json';
import {
  InteractiveMapBulkPlayersDialog,
  InteractiveMapPlayerDialog,
} from '@/components/interactive-map/InteractiveMapPlayerDialogs';

vi.mock('react-dropzone', () => ({
  useDropzone: (options: { onDropAccepted?: (files: File[]) => void }) => ({
    getRootProps: (props: Record<string, unknown> = {}) => ({
      ...props,
      onClick: () => options.onDropAccepted?.([
        new File(['image'], 'Alpha_Player.png', { type: 'image/png' }),
      ]),
    }),
    getInputProps: () => ({}),
    isDragActive: false,
  }),
}));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const testI18n = i18next.createInstance();

beforeAll(async () => {
  await testI18n.init({
    lng: 'en',
    resources: { en: { translation: en } },
  });
});

describe('interactive map player dialog', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    vi.unstubAllGlobals();
    root = null;
    container = null;
  });

  it('places Delete beside Cancel and Save and invokes the existing delete action', () => {
    const onDelete = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <I18nextProvider i18n={testI18n}>
          <InteractiveMapPlayerDialog
            open
            isEditing
            name="Player One"
            existingImageUrl="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="
            error={null}
            busy={false}
            onDelete={onDelete}
            onOpenChange={vi.fn()}
            onNameChange={vi.fn()}
            onImageChange={vi.fn()}
            onImageRemove={vi.fn()}
            onSave={vi.fn()}
          />
        </I18nextProvider>,
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    const footer = dialog?.querySelector('.personal-map-alliance-dialog__footer');
    const imageHeading = dialog?.querySelector('.map-player-image-heading');
    expect(dialog?.querySelector('.personal-map-delete-warning')).toBeNull();
    expect(imageHeading?.querySelector('span')?.textContent).toBe('Player image');
    expect(imageHeading?.querySelector('.map-player-image-remove')?.textContent?.trim())
      .toBe('Remove image');
    expect([...footer?.querySelectorAll('button') ?? []].map((button) => button.textContent?.trim()))
      .toEqual(['Delete', 'Cancel', 'Save']);

    act(() => {
      [...(footer?.querySelectorAll('button') ?? [])]
        .find((button) => button.textContent?.trim() === 'Delete')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('previews bulk-selected players with the same picture-and-name row as the player list', () => {
    vi.stubGlobal('URL', Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => 'blob:alpha-player'),
      revokeObjectURL: vi.fn(),
    }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <I18nextProvider i18n={testI18n}>
          <InteractiveMapBulkPlayersDialog
            open
            busy={false}
            error={null}
            remainingSlots={10}
            onOpenChange={vi.fn()}
            onAdd={vi.fn().mockResolvedValue(undefined)}
          />
        </I18nextProvider>,
      );
    });

    act(() => {
      document.body.querySelector('.map-player-image-dropzone')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    const playerImage = dialog?.querySelector('.map-player-sidebar-image');
    expect(playerImage?.getAttribute('src')).toBe('blob:alpha-player');
    expect(playerImage?.getAttribute('alt')).toBe('Alpha Player picture');
    expect(dialog?.querySelector('.map-alliance-name')?.textContent).toBe('Alpha Player');
  });
});

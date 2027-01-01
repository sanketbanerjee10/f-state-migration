// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PersonalMapPageHeader,
  type PersonalMapDeleteProgressStep,
} from '@/components/interactive-map/PersonalMapPageHeader';
import { createDefaultGamePlayerAvatar } from '@/lib/gamePlayerAvatar';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('wouter', () => ({
  Link: ({ children, href, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a href={typeof href === 'string' ? href : undefined} {...props}>{children}</a>
  ),
}));

vi.mock('@/components/LanguageSelector', () => ({
  LanguageSelector: () => <button type="button" data-testid="language-selector" />,
}));
vi.mock('@/components/MapImageDownloadButton', () => ({
  MapImageDownloadButton: ({ className }: { className?: string }) => (
    <button type="button" className={className} data-tour="download" />
  ),
}));

describe('personal map page header save button', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('links the back button to the map page', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
        />,
      );
    });

    const backLink = container.querySelector<HTMLAnchorElement>('.interactive-map-back');
    expect(backLink?.getAttribute('href')).toBe('/map');
  });

  it('stays enabled and explains automatic syncing while the map is saving', () => {
    const save = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={{ state: 'saving', autoSaving: true, save }}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('.personal-map-toolbar-save');
    expect(button?.disabled).toBe(false);
    expect(button?.title).toBe('personalMap.autoSavingMap');

    act(() => button?.click());
    expect(save).toHaveBeenCalledOnce();
  });

  it('can hide the save button while automatic saving remains enabled', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={{ state: 'saving', autoSaving: true, save: vi.fn() }}
          showSaveButton={false}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
        />,
      );
    });

    expect(container.querySelector('.personal-map-toolbar-save')).toBeNull();
  });

  it.each([
    ['saved', 'svg.map-save-icon-success'],
    ['error', 'svg.map-save-icon-error'],
  ] as const)('shows the expected icon for %s save state', (state, iconSelector) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={{ state, autoSaving: false, save: vi.fn() }}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('.personal-map-toolbar-save');
    expect(button?.dataset.saveState).toBe(state);
    expect(button?.querySelector(iconSelector)).not.toBeNull();
  });

  it('shows a sign-in action when no account is present', () => {
    const signIn = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={signIn}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    const button = [...container.querySelectorAll('button')]
      .find((candidate) => candidate.textContent?.includes('game.account.signIn'));
    expect(button).toBeDefined();

    act(() => button?.click());
    expect(signIn).toHaveBeenCalledOnce();
  });

  it('can hide account and share actions for offline editors', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          mapName="Offline map"
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          showAccountControls={false}
          showShare={false}
        />,
      );
    });

    expect(container.querySelector('.personal-map-page-title')?.textContent).toBe('Offline map');
    expect(container.querySelector('[data-tour="share"]')).toBeNull();
    expect(container.querySelector('.personal-map-header-action')).toBeNull();
    expect(container.querySelector('.map-image-download.personal-map-header-download')).toBeNull();
  });

  it('opens one map-file action and supports importing or exporting from its dialog', () => {
    const onImportMap = vi.fn();
    const onExportMap = vi.fn();
    const file = new File(['{}'], 'map.json', { type: 'application/json' });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onImportMap={onImportMap}
          onExportMap={onExportMap}
        />,
      );
    });

    const importInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(importInput?.accept).toContain('application/json');
    Object.defineProperty(importInput, 'files', { configurable: true, value: [file] });
    const fileActionsButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="personal-map-file-actions"]',
    );
    expect(fileActionsButton).not.toBeNull();
    expect(container.querySelector('button[aria-label="personalMap.importMap"]')).toBeNull();
    expect(container.querySelector('button[aria-label="personalMap.exportMap"]')).toBeNull();

    act(() => fileActionsButton?.click());
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('h2')?.textContent).toBe('personalMap.mapTransfer');
    expect(dialog?.querySelector('[role="separator"]')?.textContent).toBe('personalMap.or');

    const importInputClick = vi.spyOn(importInput!, 'click').mockImplementation(() => {});
    const importButton = [...(dialog?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      .find((button) => button.textContent?.includes('personalMap.importMap'));
    act(() => importButton?.click());
    expect(importInputClick).toHaveBeenCalledOnce();
    act(() => importInput?.dispatchEvent(new Event('change', { bubbles: true })));
    expect(onImportMap).toHaveBeenCalledWith(file);

    act(() => fileActionsButton?.click());
    const reopenedDialog = document.body.querySelector('[role="dialog"]');
    const exportButton = [...(reopenedDialog?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      .find((button) => button.textContent?.includes('personalMap.exportMap'));
    act(() => exportButton?.click());
    expect(onExportMap).toHaveBeenCalledOnce();
  });

  it('shows the header download action alongside Share when enabled', () => {
    const onShare = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          showImageDownload
          onShare={onShare}
          onSignIn={vi.fn()}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    expect(container.querySelector(
      '.map-image-download.personal-map-header-download[data-tour="download"]',
    ))
      .not.toBeNull();
    const share = container.querySelector<HTMLButtonElement>('[data-tour="share"]');
    expect(share).not.toBeNull();
    act(() => share?.click());
    expect(onShare).toHaveBeenCalledOnce();
  });

  it('lets account holders switch maps and open the create-map flow', () => {
    const onMapChange = vi.fn();
    const onCreateMap = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          username="player"
          maps={[
            {
              id: 'map-1',
              mapName: 'Spring campaign',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
            {
              id: 'map-2',
              mapName: 'Fall campaign',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
          ]}
          selectedMapId="map-1"
          onMapChange={onMapChange}
          onCreateMap={onCreateMap}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    const selector = container.querySelector<HTMLButtonElement>('.personal-map-map-selector');
    expect(selector?.textContent).toContain('Spring campaign');
    act(() => {
      selector?.dispatchEvent(new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        ctrlKey: false,
      }));
    });
    const secondMap = [...document.body.querySelectorAll('[role="menuitemradio"]')]
      .find((item) => item.textContent?.trim() === 'Fall campaign');
    expect(secondMap).not.toBeNull();
    act(() => secondMap?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onMapChange).toHaveBeenCalledWith('map-2');

    const createButton = container.querySelector<HTMLButtonElement>('.personal-map-create-map-button');
    act(() => createButton?.click());
    expect(onCreateMap).toHaveBeenCalledOnce();
  });

  it('warns before deleting a map from the top bar', async () => {
    const onDeleteMap = vi.fn().mockResolvedValue(undefined);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          mapName="Capital War"
          onDeleteMap={onDeleteMap}
          onExportMap={vi.fn()}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
        />,
      );
    });

    const deleteButton = container.querySelector<HTMLButtonElement>('[data-testid="delete-map"]');
    expect(deleteButton?.textContent).toBe('');
    expect(deleteButton?.getAttribute('aria-label')).toBe('personalMap.deleteMap');
    expect(deleteButton?.className).toContain('personal-map-header-delete-map');
    const headerButtons = [...container.querySelectorAll<HTMLButtonElement>(
      '.interactive-map-header-actions > button',
    )];
    expect(headerButtons.indexOf(container.querySelector<HTMLButtonElement>(
      '[data-testid="personal-map-file-actions"]',
    )!)).toBeLessThan(headerButtons.indexOf(deleteButton!));
    act(() => deleteButton?.click());

    const dialog = document.body.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('personalMap.deleteMapConfirmTitle');
    expect(dialog?.textContent).toContain('personalMap.deleteMapConfirmDescription');
    expect(onDeleteMap).not.toHaveBeenCalled();

    await act(async () => {
      dialog?.querySelector<HTMLButtonElement>('[data-testid="confirm-delete-map"]')?.click();
      await Promise.resolve();
    });
    expect(onDeleteMap).toHaveBeenCalledOnce();
  });

  it('keeps the delete dialog open and locked while showing deletion progress', async () => {
    let finishDelete: (() => void) | undefined;
    const onDeleteMap = vi.fn((onProgress: (step: PersonalMapDeleteProgressStep) => void) =>
      new Promise<void>((resolve) => {
        finishDelete = resolve;
        onProgress('deleting');
      }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          mapName="Canyon Clash"
          onDeleteMap={onDeleteMap}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
        />,
      );
    });

    act(() => {
      container?.querySelector<HTMLButtonElement>('[data-testid="delete-map"]')?.click();
    });
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="confirm-delete-map"]')?.click();
      await Promise.resolve();
    });

    const dialog = document.body.querySelector('[role="alertdialog"]');
    expect(dialog?.querySelector('[data-testid="delete-map-progress"]')?.textContent)
      .toContain('personalMap.deleteMapProgressSaving');
    expect(dialog?.textContent).toContain('personalMap.deleteMapProgressReplacement');
    expect(dialog?.textContent).toContain('personalMap.deleteMapProgressDeleting');
    expect(dialog?.textContent).toContain('personalMap.deleteMapProgressUpdating');
    expect(dialog?.querySelector<HTMLButtonElement>('.personal-map-delete-confirm__footer .button-secondary')
      ?.disabled).toBe(true);

    await act(async () => {
      finishDelete?.();
      await Promise.resolve();
    });
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('switches the map title to an input with confirm and cancel actions while editing', () => {
    const onRenameMap = vi.fn();
    const onSaveMapName = vi.fn();
    const onCancelMapRename = vi.fn();
    const sharedProps = {
      saveAction: null,
      canvasRef: React.createRef<HTMLCanvasElement | null>(),
      legendRef: React.createRef<HTMLElement | null>(),
      exportCanvasRef: React.createRef<(() => HTMLCanvasElement | null) | null>(),
      onShare: vi.fn(),
      onSignIn: vi.fn(),
      accountSurface: null,
      accountButtonRef: React.createRef<HTMLButtonElement | null>(),
      onAccountMenuOpenChange: vi.fn(),
      onOpenAccountSurface: vi.fn(),
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          {...sharedProps}
          mapName="Spring campaign"
          onRenameMap={onRenameMap}
        />,
      );
    });

    expect(container.querySelector('.personal-map-page-title')?.textContent).toBe('Spring campaign');
    act(() => container?.querySelector<HTMLButtonElement>('.personal-map-rename-button')?.click());
    expect(onRenameMap).toHaveBeenCalledOnce();

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          {...sharedProps}
          mapName="Spring campaign"
          isRenamingMap
          renameMapValue="Spring campaign"
          onRenameMapValueChange={vi.fn()}
          onSaveMapName={onSaveMapName}
          onCancelMapRename={onCancelMapRename}
        />,
      );
    });

    expect(container.querySelector('.personal-map-page-title')).toBeNull();
    expect(container.querySelector<HTMLInputElement>('.personal-map-title-input')?.value).toBe('Spring campaign');
    expect(container.querySelector('.personal-map-rename-button.is-confirm')).not.toBeNull();
    expect(container.querySelector('.personal-map-rename-button.is-cancel')).not.toBeNull();

    act(() => container?.querySelector<HTMLButtonElement>('.personal-map-rename-button.is-confirm')?.click());
    expect(onSaveMapName).toHaveBeenCalledOnce();
    act(() => container?.querySelector<HTMLButtonElement>('.personal-map-rename-button.is-cancel')?.click());
    expect(onCancelMapRename).toHaveBeenCalledOnce();
  });

  it('omits map rename controls when the mobile sidebar owns them', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          mapName="Spring campaign"
          onRenameMap={vi.fn()}
          showRenameControls={false}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('.personal-map-title-group')).toBeNull();
  });

  it('opens the profile menu from the toolbar without a separate sign-out action', () => {
    const onAccountMenuOpenChange = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          username="player"
          avatar={createDefaultGamePlayerAvatar('player')}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          accountSurface={null}
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={onAccountMenuOpenChange}
          onOpenAccountSurface={vi.fn()}
        />,
      );
    });

    const accountButton = container.querySelector<HTMLButtonElement>('.personal-map-header-account');
    expect(accountButton?.getAttribute('aria-label')).toBe('personalMap.accountSettings');
    expect(accountButton?.getAttribute('aria-haspopup')).toBe('menu');
    expect(accountButton?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('.personal-map-sign-out')).toBeNull();

    act(() => {
      accountButton?.dispatchEvent(new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        ctrlKey: false,
      }));
    });
    expect(onAccountMenuOpenChange).toHaveBeenCalledWith(true);
  });

  it('renders the profile menu actions as accessible menu items', () => {
    const onOpenAccountSurface = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          username="player"
          avatar={createDefaultGamePlayerAvatar('player')}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          accountSurface="menu"
          accountButtonRef={React.createRef<HTMLButtonElement | null>()}
          onAccountMenuOpenChange={vi.fn()}
          onOpenAccountSurface={onOpenAccountSurface}
        />,
      );
    });

    const menu = document.body.querySelector('[role="menu"]');
    expect(menu).not.toBeNull();
    const items = [...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'personalMap.changeAvatar',
      'personalMap.changePassword',
      'game.account.signOut',
    ]);

    act(() => items[0]?.click());
    expect(onOpenAccountSurface).toHaveBeenCalledWith('avatar');
  });
});

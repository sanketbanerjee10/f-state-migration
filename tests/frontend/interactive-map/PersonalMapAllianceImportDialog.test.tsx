// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { PersonalMapAllianceImportDialog } from '@/components/interactive-map/PersonalMapAllianceImportDialog';
import { getPersonalMap } from '@/lib/personalMapApi';
import type { PersonalMapAlliance, PersonalMapData } from '@/lib/personalMapApi';
import { readPlayerImage } from '@/lib/playerImageStore';

vi.mock('@/lib/personalMapApi', () => ({
  getPersonalMap: vi.fn(),
}));

vi.mock('@/lib/playerImageStore', () => ({
  readPlayerImage: vi.fn().mockResolvedValue(null),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('react-i18next', () => {
  const t = (key: string, options?: { count?: number }) => {
    if (key === 'personalMap.playerImport.title') return 'Import players';
    if (key === 'personalMap.playerImport.description') {
      return 'Choose a map, then select the players to import.';
    }
    if (key === 'personalMap.playerImport.capacity') {
      return `You can import up to ${options?.count} more players.`;
    }
    if (key === 'personalMap.playerImport.listLabel') return 'Players to import';
    if (key === 'personalMap.playerImport.importSelected') {
      return `Import selected players (${options?.count})`;
    }
    return key;
  };
  return { useTranslation: () => ({ t }) };
});

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('personal map alliance import dialog', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    vi.clearAllMocks();
  });

  it('selects the first other account map by default', () => {
    vi.mocked(getPersonalMap).mockReturnValue(new Promise<PersonalMapData>(() => {}));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapAllianceImportDialog
          open
          onOpenChange={vi.fn()}
          personalMaps={[
            {
              id: 'current-map',
              mapName: 'Current map',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
            {
              id: 'source-map',
              mapName: 'Source map',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
          ]}
          currentMapId="current-map"
          currentAlliances={[]}
          onImportAlliance={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    const sourcePills = dialog?.querySelectorAll<HTMLButtonElement>('.personal-map-alliance-source-pill');
    expect(dialog?.textContent).toContain('personalMap.importAlliancesTitle');
    expect(sourcePills).toHaveLength(1);
    expect(sourcePills?.[0]?.textContent).toBe('Source map');
    expect(sourcePills?.[0]?.getAttribute('aria-pressed')).toBe('true');
    expect(dialog?.querySelector('.personal-map-alliance-import-skeleton')).not.toBeNull();
  });

  it('offers the forty-player capacity when importing into a player map', async () => {
    const sourcePlayer: PersonalMapAlliance = {
      id: 'source-player',
      tag: 'PLY1',
      name: 'Source player',
      color: '#123456',
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapAllianceImportDialog
          open
          onOpenChange={vi.fn()}
          personalMaps={[{
            id: 'source-map',
            mapName: 'Source map',
            createdAt: '2026-12-14T00:00:00.000Z',
            updatedAt: '2026-12-14T00:00:00.000Z',
            shareSlug: null,
          }]}
          currentMapId="current-map"
          currentAlliances={[]}
          playerCentric
          loadMapAlliances={async () => [sourcePlayer]}
          onImportAlliance={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('You can import up to 40 more players.');
    expect(dialog?.querySelectorAll('.personal-map-alliance-import-item')).toHaveLength(1);
  });

  it('shows a loading state and reuses loaded source alliances from cache', async () => {
    let resolveMap: ((map: PersonalMapData) => void) | undefined;
    const mapRequest = new Promise<PersonalMapData>((resolve) => {
      resolveMap = resolve;
    });
    vi.mocked(getPersonalMap).mockReturnValue(mapRequest);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapAllianceImportDialog
          open
          onOpenChange={vi.fn()}
          personalMaps={[
            {
              id: 'source-map-a',
              mapName: 'Source map A',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
            {
              id: 'source-map-b',
              mapName: 'Source map B',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
          ]}
          currentMapId={null}
          currentAlliances={[]}
          onImportAlliance={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    const sourcePills = dialog?.querySelectorAll<HTMLButtonElement>('.personal-map-alliance-source-pill');
    expect(sourcePills).toHaveLength(2);
    act(() => sourcePills?.[0]?.click());
    expect(dialog?.querySelector('.personal-map-alliance-import-skeleton')).not.toBeNull();

    const sourceMapData: PersonalMapData = {
      exists: true,
      alliances: [{ id: 'alliance-a', tag: 'AAA', name: 'Alliance A', color: '#123456' }],
      initialAssignments: [],
      finalAssignments: [],
      shareToken: null,
      passwordProtected: false,
    };
    vi.mocked(getPersonalMap).mockResolvedValue(sourceMapData);
    await act(async () => {
      resolveMap?.(sourceMapData);
      await mapRequest;
    });

    await act(async () => {
      sourcePills?.[1]?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      sourcePills?.[0]?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(getPersonalMap).toHaveBeenCalledTimes(2);
    expect(dialog?.querySelectorAll('.personal-map-alliance-import-item')).toHaveLength(1);
    expect(dialog?.querySelector('.personal-map-alliance-import-list')
      ?.classList.contains('has-fewer-than-five')).toBe(true);
    const selectedSource = dialog?.querySelector<HTMLButtonElement>('.personal-map-alliance-source-pill.is-selected');
    expect(selectedSource?.getAttribute('aria-pressed')).toBe('true');
    act(() => selectedSource?.click());
    expect(dialog?.querySelectorAll('.personal-map-alliance-import-item')).toHaveLength(1);
  });

  it('does not expose server error details when an alliance import fails', async () => {
    vi.mocked(getPersonalMap).mockResolvedValue({
      exists: true,
      alliances: [{ id: 'alliance-a', tag: 'AAA', name: 'Alliance A', color: '#123456' }],
      modes: [],
      shareToken: null,
      passwordProtected: false,
    });
    const onImportAlliance = vi.fn().mockRejectedValue(new Error('HTTP 403: private server detail'));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <PersonalMapAllianceImportDialog
          open
          onOpenChange={vi.fn()}
          personalMaps={[{
            id: 'source-map',
            mapName: 'Source map',
            createdAt: '2026-12-14T00:00:00.000Z',
            updatedAt: '2026-12-14T00:00:00.000Z',
            shareSlug: null,
          }]}
          currentMapId={null}
          currentAlliances={[]}
          onImportAlliance={onImportAlliance}
        />,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    const importButton = [...(dialog?.querySelectorAll('button') ?? [])]
      .find((button) => button.textContent?.includes('personalMap.importAlliancesButton'));
    await act(async () => {
      importButton?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(dialog?.textContent).not.toContain('private server detail');
    expect(dialog?.textContent).not.toContain('personalMap.importAlliancesFailed');
    expect(toast.error).toHaveBeenCalledWith('personalMap.importAlliancesFailed');
  });

  it('loads offline players and passes the source player to the import callback', async () => {
    const sourcePlayer = {
      id: 'source-player-1',
      tag: 'P001',
      name: 'Player One',
      color: '#718096',
    };
    const loadMapAlliances = vi.fn().mockResolvedValue([sourcePlayer]);
    const onImportAlliance = vi.fn().mockResolvedValue(undefined);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <PersonalMapAllianceImportDialog
          open
          onOpenChange={vi.fn()}
          personalMaps={[{
            id: 'source-map',
            mapName: 'Source map',
            createdAt: '2026-12-14T00:00:00.000Z',
            updatedAt: '2026-12-14T00:00:00.000Z',
            shareSlug: null,
          }]}
          currentMapId="current-map"
          currentAlliances={[]}
          playerCentric
          loadMapAlliances={loadMapAlliances}
          onImportAlliance={onImportAlliance}
        />,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Import players');
    expect(loadMapAlliances).toHaveBeenCalledWith('source-map');
    expect(getPersonalMap).not.toHaveBeenCalled();
    expect(dialog?.querySelector('.personal-map-alliance-import-color')).toBeNull();
    expect(dialog?.querySelector('.personal-map-alliance-import-player-placeholder svg')).not.toBeNull();
    expect(dialog?.querySelector('.personal-map-alliance-import-player-name')?.textContent).toBe('Player One');
    expect(dialog?.querySelector('.personal-map-alliance-import-item')?.textContent).not.toContain('P001');
    expect(readPlayerImage).toHaveBeenCalledWith('source-player-1');

    const importButton = [...(dialog?.querySelectorAll('button') ?? [])]
      .find((button) => button.textContent?.includes('Import selected players'));
    await act(async () => {
      importButton?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(onImportAlliance).toHaveBeenCalledWith({
      tag: 'P001',
      name: 'Player One',
      color: '#718096',
    }, sourcePlayer);
  });
});

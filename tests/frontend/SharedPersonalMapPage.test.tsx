// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client/custom-fetch';
import { SharedPersonalMapPage } from '@/pages/SharedPersonalMapPage';

const mocks = vi.hoisted(() => ({
  useQuery: vi.fn(),
  useRoute: vi.fn(),
  unlockSharedPersonalMap: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: mocks.useQuery,
}));

vi.mock('wouter', () => ({
  useRoute: mocks.useRoute,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/lib/personalMapApi', () => ({
  getSharedPersonalMap: vi.fn(),
  MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH: 32,
  unlockSharedPersonalMap: mocks.unlockSharedPersonalMap,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/components/interactive-map/InteractiveMapEditor', () => ({
  InteractiveMapEditor: ({
    onPlaybackActionChange,
    defaultCompare,
  }: {
    defaultCompare?: boolean;
    onPlaybackActionChange?: (action: {
      isPlaying: boolean;
      isPaused: boolean;
      isCompleted: boolean;
      playbackDurationMs: number;
      toggle: () => void;
    } | null) => void;
  }) => {
    React.useEffect(() => {
      onPlaybackActionChange?.({
        isPlaying: false,
        isPaused: false,
        isCompleted: false,
        playbackDurationMs: 10000,
        toggle: vi.fn(),
      });
    }, [onPlaybackActionChange]);
    return <div data-testid="shared-map-rendered" data-default-compare={defaultCompare} />;
  },
}));

vi.mock('@/components/LanguageSelector', () => ({ LanguageSelector: () => null }));
vi.mock('@/components/MapImageDownloadButton', () => ({ MapImageDownloadButton: () => null }));
vi.mock('@/components/PageLoader', () => ({ PageLoader: () => <div>loading</div> }));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('shared personal map password gate', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;
  let originalReferrer: HTMLMetaElement | null = null;
  let originalReferrerContent: string | null = null;

  beforeEach(() => {
    mocks.useRoute.mockReturnValue([true, { token: 'share-reference' }]);
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    if (originalReferrer) originalReferrer.content = originalReferrerContent ?? '';
    else document.querySelector('meta[name="referrer"]')?.remove();
    originalReferrer = null;
    originalReferrerContent = null;
    vi.clearAllMocks();
  });

  function makeMapError(code: string): ApiError<{ code: string }> {
    const response = new Response(JSON.stringify({ code }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
    return new ApiError(response, { code }, { method: 'GET', url: '/api/map/shared/share-reference' });
  }

  it('asks for the password, reports an incorrect password, and loads after unlock', async () => {
    originalReferrer = document.querySelector<HTMLMetaElement>('meta[name="referrer"]');
    originalReferrerContent = originalReferrer?.content ?? null;
    const sharedMap = {
      exists: true as const,
      alliances: [],
      initialAssignments: [],
      finalAssignments: [],
    };
    const unlockedQuery = {
      isPending: false,
      isError: false,
      error: null,
      data: sharedMap,
      refetch: vi.fn(),
    };
    const refetch = vi.fn(async () => {
      mocks.useQuery.mockReturnValue(unlockedQuery);
      return { isError: false, data: sharedMap };
    });
    mocks.useQuery.mockReturnValue({
      isPending: false,
      isError: true,
      error: makeMapError('map_password_required'),
      data: undefined,
      refetch,
    });
    mocks.unlockSharedPersonalMap
      .mockRejectedValueOnce(makeMapError('invalid_password'))
      .mockResolvedValueOnce(undefined);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(<SharedPersonalMapPage />));

    expect(container.querySelector('#shared-map-password')).not.toBeNull();
    expect(container.textContent).toContain('personalMap.sharedMapPasswordTitle');

    const input = container.querySelector<HTMLInputElement>('#shared-map-password');
    expect(input?.maxLength).toBe(32);
    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'wrong-password');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container?.querySelector<HTMLButtonElement>('form button[type="submit"]')?.click();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('personalMap.sharedMapPasswordIncorrect');
    expect(refetch).not.toHaveBeenCalled();

    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'correct-password');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container?.querySelector<HTMLButtonElement>('form button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(mocks.unlockSharedPersonalMap).toHaveBeenNthCalledWith(2, 'share-reference', 'correct-password');
    expect(refetch).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-testid="shared-map-rendered"]')).not.toBeNull();
  });

  it('places icon-only playback beside the language controls and omits sharing', () => {
    mocks.useQuery.mockReturnValue({
      isPending: false,
      isError: false,
      error: null,
      data: {
        exists: true,
        alliances: [],
        initialAssignments: [],
        finalAssignments: [],
      },
      refetch: vi.fn(),
    });

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(<SharedPersonalMapPage />));

    const toolbar = container.querySelector('.public-map-language');
    const playbackButton = toolbar?.querySelector<HTMLButtonElement>('.shared-map-playback-button');
    expect(playbackButton).not.toBeNull();
    expect(playbackButton?.getAttribute('aria-label')).toBe('personalMap.playModes');
    expect(playbackButton?.textContent).toBe('');
    expect(container.querySelector('[data-testid="shared-map-rendered"]')?.getAttribute('data-default-compare')).toBe('true');
    expect(container.querySelector('.map-share-button')).toBeNull();
  });
});

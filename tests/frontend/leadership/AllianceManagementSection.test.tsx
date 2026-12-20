// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllianceManagementSection } from '@/components/dashboard/AllianceManagementSection';

const mocks = vi.hoisted(() => ({
  createAlliance: vi.fn(),
}));

vi.mock('@/lib/api-client', () => ({
  getGetActiveAlliancesQueryKey: () => ['active-alliances'],
  getListAdminAlliancesQueryKey: () => ['admin-alliances'],
  useCreateAdminAlliance: () => ({
    mutateAsync: mocks.createAlliance,
    isPending: false,
  }),
  useUpdateAdminAlliance: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('@/lib/adminAlliancesCache', () => ({
  clearCachedAdminAlliances: vi.fn(),
  useCachedAdminAlliances: () => ({ data: [], isLoading: false, isError: false }),
}));

vi.mock('@/lib/activeAlliancesCache', () => ({
  clearCachedActiveAlliances: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let queryClient: QueryClient | null = null;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  queryClient?.clear();
  container?.remove();
  root = null;
  container = null;
  queryClient = null;
  vi.clearAllMocks();
});

describe('AllianceManagementSection', () => {
  it('saves a new alliance from the form with only a tag', async () => {
    mocks.createAlliance.mockResolvedValue({});
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    queryClient = new QueryClient();

    await act(async () => {
      root?.render(
        <QueryClientProvider client={queryClient!}>
          <AllianceManagementSection />
        </QueryClientProvider>,
      );
    });

    const addButton = container.querySelector<HTMLButtonElement>('[data-testid="add-alliance"]');
    await act(async () => addButton?.click());

    const tagInput = container.querySelector<HTMLInputElement>('[data-testid="alliance-tag-input"]');
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    valueSetter?.call(tagInput, 'TAG');
    await act(async () => {
      tagInput?.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const nameInput = container.querySelector<HTMLInputElement>('[data-testid="alliance-name-input"]');
    expect(nameInput?.required).toBe(false);

    const form = container.querySelector('form');
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mocks.createAlliance).toHaveBeenCalledWith({
      data: {
        tag: 'TAG',
        name: 'TAG',
        displayOrder: 0,
        color: '#C6FF00',
      },
    });
  });
});

import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, createElement, useLayoutEffect } from 'react';
import { createRoot } from 'test-renderer';

import type { AppUpdate } from '../appUpdate';
import { useAppUpdate } from '../useAppUpdate';

const IDLE = { isUpdatePending: false, isChecking: false, isDownloading: false };
/** Som den ekte modulen: `useUpdates` tegner på nytt når tilstanden endres. */
const mock = {
  state: IDLE,
  listeners: new Set<() => void>(),
  set(patch: Partial<typeof IDLE>) {
    mock.state = { ...mock.state, ...patch };
    mock.listeners.forEach((fn) => fn());
  },
  subscribe(fn: () => void) {
    mock.listeners.add(fn);
    return () => mock.listeners.delete(fn);
  },
  check: jest.fn<() => Promise<{ isAvailable: boolean; isRollBackToEmbedded: boolean }>>(),
  fetch: jest.fn<() => Promise<void>>(),
  reload: jest.fn<() => Promise<void>>(),
};

jest.mock('expo-updates', () => ({
  isEnabled: true,
  useUpdates: () => {
    const state = jest.requireActual<typeof import('react')>('react').useSyncExternalStore(mock.subscribe, () => mock.state);
    return { currentlyRunning: { createdAt: new Date(2026, 11, 24, 18, 1), isEmbeddedLaunch: false }, ...state };
  },
  checkForUpdateAsync: () => mock.check(),
  fetchUpdateAsync: () => mock.fetch(),
  reloadAsync: () => mock.reload(),
}));

let app: AppUpdate | null = null;
function Probe() {
  const value = useAppUpdate();
  useLayoutEffect(() => {
    app = value;
  });
  return null;
}

/** `__DEV__` er på i testene, og da finnes ikke oppdateringer. Slås av mens testen kjører. */
async function run(fn: () => Promise<void>) {
  const g = globalThis as unknown as { __DEV__: boolean };
  g.__DEV__ = false;
  const root = createRoot();
  try {
    await act(async () => root.render(createElement(Probe)));
    await fn();
  } finally {
    await act(async () => root.unmount());
    g.__DEV__ = true;
  }
}
const press = () => act(async () => app?.press());

describe('hente og ta i bruk en oppdatering', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mock.state = IDLE;
    mock.fetch.mockResolvedValue(undefined);
    mock.reload.mockResolvedValue(undefined);
  });

  it('henter en ny, men starter ikke på nytt av seg selv', () =>
    run(async () => {
      mock.check.mockResolvedValue({ isAvailable: true, isRollBackToEmbedded: false });
      expect(app?.phase).toBe('idle');
      mock.fetch.mockImplementation(async () => mock.set({ isUpdatePending: true }));
      await press();
      expect(mock.fetch).toHaveBeenCalledTimes(1);
      expect(mock.reload).not.toHaveBeenCalled();
      expect(app?.phase).toBe('ready');
      await press();
      expect(mock.reload).toHaveBeenCalledTimes(1);
      expect(mock.check).toHaveBeenCalledTimes(1);
    }));

  it('sier fra når det ikke er noe nytt, og når den ikke fikk sjekket', () =>
    run(async () => {
      mock.check.mockResolvedValue({ isAvailable: false, isRollBackToEmbedded: false });
      await press();
      expect(app?.phase).toBe('none');
      expect(mock.fetch).not.toHaveBeenCalled();
      mock.check.mockRejectedValue(new Error('ingen nett'));
      await press();
      expect(app?.phase).toBe('failed');
    }));

  it('gjør ingenting mens den nyeste hentes', async () => {
    mock.set({ isDownloading: true });
    await run(async () => {
      expect(app?.phase).toBe('busy');
      await press();
      expect(mock.check).not.toHaveBeenCalled();
      expect(mock.fetch).not.toHaveBeenCalled();
    });
  });
});

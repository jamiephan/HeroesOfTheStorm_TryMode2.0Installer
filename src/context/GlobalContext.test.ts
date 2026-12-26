import { describe, expect, it, vi } from 'vite-plus/test';
import { globalReducer, initialGlobalState } from './GlobalContext';
import type { AppSettings, MapSlot, UpdateCheckResult } from '../types';

const sampleSettings: AppSettings = {
  appName: 'Try Mode 2.0 Installer',
  heroesPath: 'C:\\Games\\Heroes of the Storm',
  heroesPathSource: 'productDb',
  showStormMapGenerator: false,
  skipHeroesPathCheck: false,
  showStormMapGeneratorDescription: true,
  showMapInstallDescription: true,
  showConfirmDeletedMap: true,
  installedMaps: ['trymode'],
  activeStormMapGeneratorWindows: [],
  platform: 'windows',
  mapFilterText: '',
  revision: 2,
};

const sampleSlots: MapSlot[] = [
  {
    id: 'trymode',
    name: 'Try Mode',
    description: { text: 'Try Mode map', inGamePath: null },
  },
];

describe('globalReducer', () => {
  it('bootstraps app version, settings, and map slots', () => {
    const next = globalReducer(initialGlobalState, {
      type: 'SET_BOOTSTRAP',
      appVersion: '2.0.0',
      settings: sampleSettings,
      mapSlots: sampleSlots,
    });

    expect(next.appVersion).toBe('2.0.0');
    expect(next.settings).toEqual(sampleSettings);
    expect(next.mapSlots).toEqual(sampleSlots);
  });

  it('shows and hides dialogs cleanly', () => {
    const cb = vi.fn();
    const shown = globalReducer(initialGlobalState, {
      type: 'SHOW_DIALOG',
      payload: {
        title: 'Confirm',
        message: 'Proceed?',
        confirmLabel: 'Delete',
        callback: cb,
      },
    });
    expect(shown.dialog.show).toBe(true);
    expect(shown.dialog.confirmLabel).toBe('Delete');
    expect(shown.dialog.callback).toBe(cb);

    const hidden = globalReducer(shown, { type: 'HIDE_DIALOG' });
    expect(hidden.dialog.show).toBe(false);
    expect(hidden.dialog.callback).toBeUndefined();
    // Content stays in place for the fade-out.
    expect(hidden.dialog.title).toBe('Confirm');
    expect(hidden.dialog.confirmLabel).toBe('Delete');
  });

  it('adds toasts and dismisses only the given one', () => {
    const first = globalReducer(initialGlobalState, {
      type: 'SHOW_TOAST',
      toast: { id: 1, title: 'A', message: 'a' },
    });
    const both = globalReducer(first, {
      type: 'SHOW_TOAST',
      toast: { id: 2, title: 'B', message: 'b' },
    });
    const next = globalReducer(both, { type: 'DISMISS_TOAST', id: 1 });
    expect(next.toasts.map((toast) => toast.id)).toEqual([2]);
  });

  it('ignores settings snapshots older than the one shown', () => {
    const current = globalReducer(initialGlobalState, {
      type: 'SET_SETTINGS',
      settings: sampleSettings,
    });

    const stale = globalReducer(current, {
      type: 'SET_SETTINGS',
      settings: { ...sampleSettings, revision: 1, installedMaps: [] },
    });
    expect(stale).toBe(current);

    const newer = globalReducer(current, {
      type: 'SET_SETTINGS',
      settings: { ...sampleSettings, revision: 3, installedMaps: [] },
    });
    expect(newer.settings?.installedMaps).toEqual([]);

    const staleBootstrap = globalReducer(newer, {
      type: 'SET_BOOTSTRAP',
      appVersion: '2.0.0',
      settings: sampleSettings,
      mapSlots: sampleSlots,
    });
    expect(staleBootstrap.settings?.revision).toBe(3);
    expect(staleBootstrap.mapSlots).toEqual(sampleSlots);
  });

  it('opens and closes the settings modal cleanly', () => {
    const opened = globalReducer(initialGlobalState, { type: 'OPEN_SETTINGS_MODAL' });
    expect(opened.settingsModalOpen).toBe(true);

    const closed = globalReducer(opened, { type: 'CLOSE_SETTINGS_MODAL' });
    expect(closed.settingsModalOpen).toBe(false);
  });

  it('manages updater check and install progress lifecycle', () => {
    const checking = globalReducer(initialGlobalState, { type: 'UPDATE_CHECK_START' });
    expect(checking.updateModalOpen).toBe(true);
    expect(checking.isCheckingUpdate).toBe(true);

    const updateResult: UpdateCheckResult = {
      currentVersion: '2.0.0',
      latestVersion: '2.1.0',
      updateAvailable: true,
      canAutoInstall: true,
      releaseNotes: 'Bug fixes',
      releaseUrl:
        'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest',
      publishedAt: '2026-12-16T00:00:00Z',
    };

    const checked = globalReducer(checking, {
      type: 'UPDATE_CHECK_SUCCESS',
      result: updateResult,
    });
    expect(checked.isCheckingUpdate).toBe(false);
    expect(checked.updateResult?.latestVersion).toBe('2.1.0');

    const downloading = globalReducer(checked, { type: 'UPDATE_INSTALL_START' });
    expect(downloading.isInstallingUpdate).toBe(true);

    const progressing = globalReducer(downloading, {
      type: 'UPDATE_INSTALL_PROGRESS',
      progress: { stage: 'downloading', downloaded: 500, total: 1000 },
    });
    expect(progressing.updateProgress?.downloaded).toBe(500);

    const closed = globalReducer(progressing, { type: 'CLOSE_UPDATE_MODAL' });
    expect(closed.updateModalOpen).toBe(false);
    expect(closed.isInstallingUpdate).toBe(false);
    expect(closed.updateProgress).toBeNull();

    const silentFound = globalReducer(initialGlobalState, {
      type: 'UPDATE_CHECK_SUCCESS',
      result: updateResult,
      openModal: true,
    });
    expect(silentFound.updateModalOpen).toBe(true);
    expect(silentFound.updateResult?.latestVersion).toBe('2.1.0');
  });
});

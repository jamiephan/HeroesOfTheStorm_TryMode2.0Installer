import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import App from '../App';
import type { AppSettings, MapSlot, TryModeCatalog, UpdateCheckResult } from '../types';

const invokeMock = vi.fn();
const listenMock = vi.fn();
const onDragDropEventMock = vi.fn();
const minimizeMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: (...args: unknown[]) => listenMock(...args),
}));

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ minimize: () => minimizeMock() }),
}));

vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: (...args: unknown[]) => onDragDropEventMock(...args),
  }),
}));

const baseMapSlots: MapSlot[] = [
  {
    id: 'trymode',
    name: 'Try Mode',
    description: { text: 'Try Mode description', inGamePath: null },
  },
  {
    id: 'beginner',
    name: 'Tutorial: Beginner',
    description: {
      text: 'Beginner Tutorial.',
      inGamePath: ['Settings', 'Tutorials', 'Tutorial'],
    },
  },
];

const baseCatalog: TryModeCatalog = {
  releaseTitle: 'Release 2026',
  releaseUrl: 'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/latest',
  publishedAt: '2026-12-15T00:00:00Z',
  maps: [
    {
      assetName: 'Alterac.Pass.stormmap',
      displayName: 'Alterac Pass',
      prettyName: 'Alterac Pass',
      isAi: false,
    },
    {
      assetName: 'Cursed.Hollow.AI.stormmap',
      displayName: 'Cursed Hollow',
      prettyName: 'Cursed Hollow (AI)',
      isAi: true,
    },
  ],
};

type EventHandler = (event: { payload: unknown }) => void;

function createSettings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    appName: 'Try Mode 2.0 Installer',
    heroesPath: 'D:\\Games\\Heroes of the Storm',
    heroesPathSource: 'productDb',
    showStormMapGenerator: true,
    skipHeroesPathCheck: false,
    showStormMapGeneratorDescription: true,
    showMapInstallDescription: true,
    showConfirmDeletedMap: true,
    installedMaps: ['trymode'],
    activeStormMapGeneratorWindows: [],
    platform: 'windows',
    mapFilterText: '',
    revision: 1,
    ...overrides,
  };
}

describe('App UI integration', () => {
  let currentSettings: AppSettings;
  let updateCheckResponse: UpdateCheckResult;
  let eventHandlers: Map<string, EventHandler>;

  /** Simulates the backend store: every change gets the next revision. */
  const commitSettings = (patch: Partial<AppSettings>) => {
    currentSettings = { ...currentSettings, ...patch, revision: currentSettings.revision + 1 };
    return currentSettings;
  };

  const emitEvent = (name: string, payload: unknown) => {
    eventHandlers.get(name)?.({ payload });
  };

  beforeEach(() => {
    invokeMock.mockReset();
    listenMock.mockReset();
    eventHandlers = new Map();
    listenMock.mockImplementation((name: string, handler: EventHandler) => {
      eventHandlers.set(name, handler);
      return Promise.resolve(() => {});
    });
    onDragDropEventMock.mockReset();
    minimizeMock.mockReset();
    minimizeMock.mockResolvedValue(undefined);
    onDragDropEventMock.mockResolvedValue(() => {});

    currentSettings = createSettings();
    updateCheckResponse = {
      currentVersion: '2.0.0',
      latestVersion: '2.0.0',
      updateAvailable: false,
      canAutoInstall: false,
      releaseNotes: null,
      releaseUrl:
        'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest',
      publishedAt: '2026-12-16T00:00:00Z',
    };

    invokeMock.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
      switch (cmd) {
        case 'get_app_version':
          return Promise.resolve('2.0.0');
        case 'get_map_slots':
          return Promise.resolve(baseMapSlots);
        case 'get_settings':
          return Promise.resolve(currentSettings);
        case 'get_trymode_catalog':
          return Promise.resolve(baseCatalog);
        case 'update_settings':
          return Promise.resolve(commitSettings((args?.patch ?? {}) as Partial<AppSettings>));
        case 'pick_heroes_folder':
          return Promise.resolve(currentSettings);
        case 'redetect_heroes_path':
          return Promise.resolve({
            settings: currentSettings,
            detection: {
              path: currentSettings.heroesPath,
              source: 'productDb',
              details: 'Detected via Battle.net Agent product.db',
            },
          });
        case 'delete_map':
          return Promise.resolve({
            settings: commitSettings({ installedMaps: [] }),
            message: 'Try Mode has been successfully deleted.',
          });
        case 'install_map_online':
          return Promise.resolve({
            settings: currentSettings,
            message: 'Map installed successfully.',
          });
        case 'open_storm_map_generator': {
          const slotId = typeof args?.slotId === 'string' ? args.slotId : '';
          if (slotId && !currentSettings.activeStormMapGeneratorWindows.includes(slotId)) {
            commitSettings({
              activeStormMapGeneratorWindows: [
                ...currentSettings.activeStormMapGeneratorWindows,
                slotId,
              ],
            });
          }
          return Promise.resolve(currentSettings);
        }
        case 'close_storm_map_generator': {
          const slotId = typeof args?.slotId === 'string' ? args.slotId : '';
          return Promise.resolve(
            commitSettings({
              activeStormMapGeneratorWindows: currentSettings.activeStormMapGeneratorWindows.filter(
                (id) => id !== slotId,
              ),
            }),
          );
        }
        case 'check_app_update':
          return Promise.resolve(updateCheckResponse);
        default:
          return Promise.resolve(undefined);
      }
    });
  });

  it('renders navbar, installed maps, storm map generator, and map table without inline configuration', async () => {
    render(<App />);

    expect(await screen.findByText('Alterac Pass')).toBeInTheDocument();
    expect(screen.queryByText('v2.0.0')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check for Updates' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Folder' })).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('D:\\Games\\Heroes of the Storm')).not.toBeInTheDocument();
    expect(screen.getByText(/Cursed Hollow/)).toBeInTheDocument();
    expect(screen.getByText('Installed Maps')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Storm Map Generator' })).toBeInTheDocument();
  });

  it('shows setup prompt with Settings and folder actions when heroesPath is missing', async () => {
    currentSettings = createSettings({ heroesPath: null, heroesPathSource: null });
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Heroes of the Storm Not Found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(await screen.findByText('Installation Folder')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Not configured')).toBeInTheDocument();
    expect(screen.queryByText('heroesPath')).not.toBeInTheDocument();
  });

  it('launches and closes Storm Map Generator windows', async () => {
    currentSettings = createSettings({
      installedMaps: [],
      activeStormMapGeneratorWindows: ['beginner'],
    });
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');

    await user.click(screen.getByRole('button', { name: 'Launch' }));
    expect(invokeMock).toHaveBeenCalledWith('open_storm_map_generator', { slotId: 'trymode' });

    const forceCloseButtons = await screen.findAllByRole('button', { name: 'Force Close' });
    expect(forceCloseButtons).toHaveLength(2);

    await user.click(forceCloseButtons[1]);
    expect(invokeMock).toHaveBeenCalledWith('close_storm_map_generator', { slotId: 'beginner' });
    expect(await screen.findByRole('button', { name: 'Launch' })).toBeInTheDocument();
  });

  it('supports signed in-app auto-update download and up-to-date status', async () => {
    updateCheckResponse = {
      currentVersion: '2.0.0',
      latestVersion: '2.2.0',
      updateAvailable: true,
      canAutoInstall: true,
      releaseNotes: 'Signed release notes',
      releaseUrl:
        'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest',
      publishedAt: '2026-12-16T00:00:00Z',
    };

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Alterac Pass');

    const installBtn = await screen.findByRole('button', { name: 'Download & Install' });
    await user.click(installBtn);

    expect(invokeMock).toHaveBeenCalledWith('install_app_update');
  });

  it('opens simplified Settings modal with folder actions, all preference switches, and streamlined version footer', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');

    expect(screen.queryByRole('button', { name: 'Links' })).not.toBeInTheDocument();

    const settingsBtn = screen.getByRole('button', { name: 'Settings' });
    expect(settingsBtn).toHaveTextContent('Settings');

    await user.click(settingsBtn);
    expect(await screen.findByDisplayValue('D:\\Games\\Heroes of the Storm')).toBeInTheDocument();
    expect(screen.queryByText('Battle.net product.db')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'About' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Folder' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'More Options' })).not.toBeInTheDocument();
    expect(screen.queryByText('showStormMapGenerator')).not.toBeInTheDocument();
    expect(screen.queryByText('skipHeroesPathCheck')).not.toBeInTheDocument();

    const dialog = screen.getByRole('dialog');
    const versionLink = within(dialog).getByRole('link', { name: 'v2.0.0' });
    expect(versionLink).toHaveAttribute(
      'href',
      'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/tag/v2.0.0',
    );
    const sourceLink = within(dialog).getByRole('link', { name: 'Source Code' });
    expect(sourceLink).toHaveAttribute(
      'href',
      'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer',
    );
    const closeButtons = dialog.querySelectorAll('button');
    const footerCloseBtn = Array.from(closeButtons).find((b) => b.textContent?.trim() === 'Close');
    expect(footerCloseBtn).toBeUndefined();
    expect(dialog.querySelector('.modal-header .btn-close')).not.toBeNull();

    const generatorSwitch = screen.getByRole('switch', { name: 'Storm Map Generator' });
    expect(generatorSwitch).toBeChecked();
    await user.click(generatorSwitch);
    expect(invokeMock).toHaveBeenCalledWith('update_settings', {
      patch: { showStormMapGenerator: false },
    });
    expect(generatorSwitch).not.toBeChecked();

    const skipCheckSwitch = screen.getByRole('switch', { name: 'Skip folder validation' });
    expect(skipCheckSwitch).not.toBeChecked();
    await user.click(skipCheckSwitch);
    expect(invokeMock).toHaveBeenCalledWith('update_settings', {
      patch: { skipHeroesPathCheck: true },
    });
    expect(skipCheckSwitch).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Open Folder' }));
    expect(invokeMock).toHaveBeenCalledWith('open_folder', {
      path: 'D:\\Games\\Heroes of the Storm',
    });

    await user.click(screen.getByRole('button', { name: 'Browse' }));
    expect(invokeMock).toHaveBeenCalledWith('pick_heroes_folder');

    await user.click(screen.getByRole('button', { name: 'Auto-Detect' }));
    expect(invokeMock).toHaveBeenCalledWith('redetect_heroes_path');
    expect(await screen.findByText('Heroes of the Storm Detected')).toBeInTheDocument();

    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
  });

  it('filters map rows live, renders empty filter state, and confirms before deleting installed maps', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');

    const filterInput = screen.getByLabelText('Filter maps');
    await user.type(filterInput, 'Cursed');

    expect(screen.queryByText('Alterac Pass')).not.toBeInTheDocument();
    expect(screen.getByText(/Cursed Hollow/)).toBeInTheDocument();

    await user.clear(filterInput);
    await user.type(filterInput, 'NoSuchMap');
    expect(screen.getByText('No maps match "NoSuchMap".')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Delete Installed Map?')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).not.toHaveClass('modal-stacked');

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('delete_map', { slotId: 'trymode' });
    });
  });

  it('checks for updates from Settings without rendering a nested alert inside the update dialog', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    updateCheckResponse = {
      currentVersion: '2.0.0',
      latestVersion: '2.1.0',
      updateAvailable: true,
      canAutoInstall: false,
      releaseNotes:
        '### Features\n\n* Added arm64 builds ([abc123](https://github.com/jamiephan/commit/abc123))',
      releaseUrl:
        'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest',
      publishedAt: '2026-12-16T00:00:00Z',
    };

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(await screen.findByRole('button', { name: 'Check for Updates' }));

    expect(invokeMock).toHaveBeenCalledWith('check_app_update');
    expect(await screen.findByText('v2.1.0')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Features' })).toBeInTheDocument();
    expect(screen.getByText(/Added arm64 builds/)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'abc123' }));
    expect(invokeMock).toHaveBeenCalledWith('open_external_url', {
      url: 'https://github.com/jamiephan/commit/abc123',
    });
    expect(screen.getByRole('button', { name: 'Open GitHub Release' })).toBeInTheDocument();

    const dialogs = screen.getAllByRole('dialog');
    expect(dialogs).toHaveLength(2);
    expect(dialogs.some((el) => el.textContent?.includes('Installation Folder'))).toBe(true);

    const updateDialog = dialogs.find((el) => el.textContent?.includes('Added arm64 builds'));
    expect(updateDialog).toBeDefined();
    expect(updateDialog).toHaveClass('modal-stacked');
    expect(updateDialog!.querySelector('[role="alert"]')).toBeNull();
    expect(updateDialog!.querySelector('.modal-header .btn-close')).not.toBeNull();
    const updateFooterClose = Array.from(updateDialog!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Close',
    );
    expect(updateFooterClose).toBeUndefined();
  });

  it('offers Try Again only when the update check failed', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('button', { name: 'Refresh' });

    const respond = invokeMock.getMockImplementation()!;
    let offline = true;
    invokeMock.mockImplementation((cmd, ...args) =>
      cmd === 'check_app_update' && offline
        ? Promise.reject('Network unreachable')
        : respond(cmd, ...args),
    );

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(await screen.findByRole('button', { name: 'Check for Updates' }));
    expect(await screen.findByText('Network unreachable')).toBeInTheDocument();

    offline = false;
    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText(/You are up to date/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try Again' })).not.toBeInTheDocument();
  });

  it('automatically checks for updates on startup and only opens the modal when a new version is available', async () => {
    updateCheckResponse = {
      currentVersion: '2.0.0',
      latestVersion: '2.1.0',
      updateAvailable: true,
      canAutoInstall: false,
      releaseNotes: 'Startup update notes',
      releaseUrl:
        'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest',
      publishedAt: '2026-12-16T00:00:00Z',
    };

    render(<App />);

    expect(await screen.findByText('v2.1.0')).toBeInTheDocument();
    expect(screen.getByText('Startup update notes')).toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).not.toHaveClass('modal-stacked');
  });

  it('disables Auto-Detect and shows loading popup while running, then re-enables on result or error', async () => {
    let resolveDetect!: (value: unknown) => void;
    let rejectDetect!: (reason?: unknown) => void;
    let callCount = 0;

    const baseImpl = invokeMock.getMockImplementation()!;
    invokeMock.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'redetect_heroes_path') {
        callCount += 1;
        if (callCount === 1) {
          return new Promise((resolve) => {
            resolveDetect = resolve;
          });
        }
        return new Promise((_resolve, reject) => {
          rejectDetect = reject;
        });
      }
      return baseImpl(cmd, args);
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');
    await user.click(screen.getByRole('button', { name: 'Settings' }));

    const autoDetectBtn = await screen.findByRole('button', { name: 'Auto-Detect' });
    expect(autoDetectBtn).not.toBeDisabled();

    await user.click(autoDetectBtn);
    expect(autoDetectBtn).toBeDisabled();
    expect(
      await screen.findByText('Searching for Heroes of the Storm installation...'),
    ).toBeInTheDocument();
    const loadingDialog = screen
      .getAllByRole('dialog')
      .find((el) => el.textContent?.includes('Searching for Heroes of the Storm installation...'))!;
    expect(loadingDialog).toHaveClass('modal-stacked');
    expect(within(loadingDialog).getByRole('status')).toBeInTheDocument();
    expect(loadingDialog.querySelector('.modal-header .btn-close')).toBeNull();

    resolveDetect({
      settings: currentSettings,
      detection: {
        path: currentSettings.heroesPath,
        source: 'productDb',
        details: 'Detected via Battle.net Agent product.db',
      },
    });

    await waitFor(() => {
      expect(autoDetectBtn).not.toBeDisabled();
    });
    expect(await screen.findByText('Heroes of the Storm Detected')).toBeInTheDocument();

    // The loading dialog closes and the result is a toast; then test the error path
    await waitFor(() => expect(loadingDialog).not.toBeInTheDocument());

    await user.click(autoDetectBtn);
    expect(autoDetectBtn).toBeDisabled();
    expect(
      await screen.findByText('Searching for Heroes of the Storm installation...'),
    ).toBeInTheDocument();

    rejectDetect('Detection failed');

    await waitFor(() => {
      expect(autoDetectBtn).not.toBeDisabled();
    });
    expect(await screen.findByText('Detection failed')).toBeInTheDocument();
  });

  it('keeps the title bar usable and the dialog on the body background while a modal is open', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');
    const settingsBtn = screen.getByRole('button', { name: 'Settings' });
    const closeBtn = screen.getByRole('button', { name: 'Close' });

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('.modal-content')).toHaveClass('bg-body');
    expect(settingsBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Minimize', hidden: true }));
    expect(minimizeMock).toHaveBeenCalledTimes(1);

    await user.click(closeBtn);
    expect(invokeMock).toHaveBeenCalledWith('close_app');
  });

  it('stays silent on startup when update check fails with a network error', async () => {
    const baseImpl = invokeMock.getMockImplementation()!;
    invokeMock.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'check_app_update') {
        return Promise.reject(new Error('Network error'));
      }
      return baseImpl(cmd, args);
    });

    render(<App />);

    await screen.findByText('Alterac Pass');
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('check_app_update');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('debounces map filter persistence across keystrokes and flushes pending updates on blur', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');

    const filterInput = screen.getByLabelText('Filter maps');
    await user.type(filterInput, 'Cursed');

    expect(screen.queryByText('Alterac Pass')).not.toBeInTheDocument();
    expect(screen.getByText(/Cursed Hollow/)).toBeInTheDocument();
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'update_settings')).toHaveLength(0);

    await waitFor(
      () => {
        expect(invokeMock).toHaveBeenCalledWith('update_settings', {
          patch: { mapFilterText: 'Cursed' },
        });
      },
      { timeout: 1000 },
    );
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'update_settings')).toHaveLength(1);

    await user.clear(filterInput);
    await user.type(filterInput, 'Alterac');
    expect(screen.getByText('Alterac Pass')).toBeInTheDocument();
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'update_settings')).toHaveLength(1);

    await user.tab();
    expect(invokeMock).toHaveBeenCalledWith('update_settings', {
      patch: { mapFilterText: 'Alterac' },
    });
    expect(invokeMock.mock.calls.filter(([cmd]) => cmd === 'update_settings')).toHaveLength(2);
  });

  it('does not re-register onDragDropEvent when toggling settings', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');
    expect(onDragDropEventMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const generatorSwitch = await screen.findByRole('switch', { name: 'Storm Map Generator' });
    await user.click(generatorSwitch);

    expect(invokeMock).toHaveBeenCalledWith('update_settings', {
      patch: { showStormMapGenerator: false },
    });
    expect(onDragDropEventMock).toHaveBeenCalledTimes(1);
  });

  it('requires confirmation before deleting an installed map when showConfirmDeletedMap is true', async () => {
    currentSettings = createSettings({
      installedMaps: ['trymode'],
      showConfirmDeletedMap: true,
    });
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Delete Installed Map?')).toBeInTheDocument();
    expect(invokeMock).not.toHaveBeenCalledWith('delete_map', { slotId: 'trymode' });

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('delete_map', { slotId: 'trymode' });
    });
  });

  it('deletes an installed map immediately without confirmation when showConfirmDeletedMap is false', async () => {
    currentSettings = createSettings({
      installedMaps: ['trymode'],
      showConfirmDeletedMap: false,
    });
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText('Delete Installed Map?')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('delete_map', { slotId: 'trymode' });
    });
  });
  it('installs an online map by asset name after confirming the override', async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByText('Alterac Pass');
    await user.click(screen.getAllByRole('button', { name: 'Install' })[0]);
    expect(await screen.findByText('Replace Installed Map?')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Replace' }));

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('install_map_online', {
        slotId: 'trymode',
        assetName: 'Alterac.Pass.stormmap',
      });
    });
    const toast = (await screen.findByText('Map installed successfully.')).closest('.toast');
    expect(toast).toHaveTextContent('Map Installed');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(toast as HTMLElement).getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(toast).not.toBeInTheDocument());
  });

  it('keeps a newer settings event when an older command response arrives later', async () => {
    currentSettings = createSettings({ installedMaps: [], revision: 5 });
    let resolveInstall!: (value: unknown) => void;
    const baseImpl = invokeMock.getMockImplementation()!;
    invokeMock.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'install_map_online') {
        return new Promise((resolve) => {
          resolveInstall = resolve;
        });
      }
      return baseImpl(cmd, args);
    });

    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('Alterac Pass');
    expect(screen.queryByText('Tutorial: Beginner', { selector: 'td' })).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Install' })[0]);
    await waitFor(() => expect(resolveInstall).toBeDefined());

    // The backend broadcasts the install (rev 6) and then a later change (rev 7)...
    const afterInstall = { ...currentSettings, installedMaps: ['trymode'], revision: 6 };
    const later = { ...afterInstall, installedMaps: ['trymode', 'beginner'], revision: 7 };
    emitEvent('settings-updated', afterInstall);
    emitEvent('settings-updated', later);
    expect(await screen.findByText('Tutorial: Beginner', { selector: 'td' })).toBeInTheDocument();

    // ...and only then does the slow install response (rev 6) arrive.
    resolveInstall({ settings: afterInstall, message: 'Map installed successfully.' });
    expect(await screen.findByText('Map installed successfully.')).toBeInTheDocument();
    expect(screen.getByText('Tutorial: Beginner', { selector: 'td' })).toBeInTheDocument();
  });

  it('shows the backend validation error when an invalid file is dropped', async () => {
    let dropHandler!: (event: { payload: unknown }) => void;
    onDragDropEventMock.mockImplementation((handler: typeof dropHandler) => {
      dropHandler = handler;
      return Promise.resolve(() => {});
    });
    const baseImpl = invokeMock.getMockImplementation()!;
    invokeMock.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'validate_map_file') {
        return Promise.reject(
          'The file you selected is invalid. It must be a .stormmap or .sc2map file.',
        );
      }
      return baseImpl(cmd, args);
    });

    render(<App />);
    await screen.findByText('Alterac Pass');
    await waitFor(() => expect(dropHandler).toBeDefined());

    const slotTarget = document.querySelector('.drop-target') as HTMLElement;
    slotTarget.getBoundingClientRect = () =>
      ({ left: 0, right: 100, top: 0, bottom: 100 }) as DOMRect;
    dropHandler({
      payload: { type: 'drop', paths: ['C:\\readme.txt'], position: { x: 10, y: 10 } },
    });

    expect(
      await screen.findByText(
        'The file you selected is invalid. It must be a .stormmap or .sc2map file.',
      ),
    ).toBeInTheDocument();
    expect(invokeMock).toHaveBeenCalledWith('validate_map_file', { filePath: 'C:\\readme.txt' });
    expect(invokeMock).not.toHaveBeenCalledWith('install_map_local', expect.anything());
  });
});

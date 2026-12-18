import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  ActionResult,
  AppSettings,
  DetectResultResponse,
  MapInstallFinishedPayload,
  MapSlot,
  SettingsPatch,
  TryModeRelease,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../types';

export const tauriApi = {
  getAppVersion: () => invoke<string>('get_app_version'),
  getMapSlots: () => invoke<MapSlot[]>('get_map_slots'),
  getSettings: () => invoke<AppSettings>('get_settings'),
  updateSettings: (patch: SettingsPatch) => invoke<AppSettings>('update_settings', { patch }),
  redetectHeroesPath: () => invoke<DetectResultResponse>('redetect_heroes_path'),
  pickHeroesFolder: () => invoke<AppSettings | null>('pick_heroes_folder'),
  pickMapFile: () => invoke<string | null>('pick_map_file'),
  getTryModeRelease: () => invoke<TryModeRelease>('get_trymode_release'),
  installMapOnline: (slotId: string, downloadUrl: string, prettyName: string) =>
    invoke<ActionResult>('install_map_online', {
      slotId,
      downloadUrl,
      prettyName,
    }),
  installMapLocal: (slotId: string, filePath: string) =>
    invoke<ActionResult>('install_map_local', { slotId, filePath }),
  deleteMap: (slotId: string) => invoke<ActionResult>('delete_map', { slotId }),
  locateInstalledMap: (slotId: string) => invoke<void>('locate_installed_map', { slotId }),
  launchInstalledMap: (slotId: string) => invoke<string>('launch_installed_map', { slotId }),
  launchOnlineMap: (downloadUrl: string, prettyName: string) =>
    invoke<string>('launch_online_map', { downloadUrl, prettyName }),
  openFolder: (path: string) => invoke<void>('open_folder', { path }),
  openExternalUrl: (url: string) => invoke<void>('open_external_url', { url }),
  openStormMapGenerator: (slotId: string) =>
    invoke<AppSettings>('open_storm_map_generator', { slotId }),
  closeStormMapGenerator: (slotId: string) =>
    invoke<AppSettings>('close_storm_map_generator', { slotId }),
  checkAppUpdate: () => invoke<UpdateCheckResult>('check_app_update'),
  installAppUpdate: () => invoke<void>('install_app_update'),
  openDevtools: () => invoke<void>('open_devtools'),
  closeApp: () => invoke<void>('close_app'),

  onSettingsUpdated: (handler: (settings: AppSettings) => void): Promise<UnlistenFn> =>
    listen<AppSettings>('settings-updated', (event) => handler(event.payload)),
  onStormMapInstallFinished: (
    handler: (payload: MapInstallFinishedPayload) => void,
  ): Promise<UnlistenFn> =>
    listen<MapInstallFinishedPayload>('stormmap-install-finished', (event) =>
      handler(event.payload),
    ),
  onUpdaterProgress: (handler: (payload: UpdateProgressEvent) => void): Promise<UnlistenFn> =>
    listen<UpdateProgressEvent>('updater-progress', (event) => handler(event.payload)),
};

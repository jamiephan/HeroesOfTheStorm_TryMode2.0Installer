export type DetectionSource =
  | 'agentApi'
  | 'productDb'
  | 'windowsRegistry'
  | 'battleNetConfig'
  | 'defaultPath';

export type Platform = 'windows' | 'macos' | 'linux';

export interface AppSettings {
  appName: string;
  heroesPath: string | null;
  heroesPathSource: DetectionSource | null;
  showStormMapGenerator: boolean;
  skipHeroesPathCheck: boolean;
  showStormMapGeneratorDescription: boolean;
  showMapInstallDescription: boolean;
  showConfirmDeletedMap: boolean;
  installedMaps: string[];
  activeStormMapGeneratorWindows: string[];
  platform: Platform;
  mapFilterText: string;
  /** Increases with every backend change; older snapshots are discarded. */
  revision: number;
}

export type BooleanSettingKey =
  | 'showStormMapGenerator'
  | 'skipHeroesPathCheck'
  | 'showStormMapGeneratorDescription'
  | 'showMapInstallDescription'
  | 'showConfirmDeletedMap';

export interface SettingsPatch {
  showStormMapGenerator?: boolean;
  skipHeroesPathCheck?: boolean;
  showStormMapGeneratorDescription?: boolean;
  showMapInstallDescription?: boolean;
  showConfirmDeletedMap?: boolean;
  mapFilterText?: string;
}

export interface MapSlotDescription {
  text: string;
  inGamePath: string[] | null;
}

export interface MapSlot {
  id: string;
  name: string;
  description: MapSlotDescription;
}

/** A map slot joined with its current state from settings. */
export interface SlotView extends MapSlot {
  installed: boolean;
  generatorOpen: boolean;
}

export interface OnlineMap {
  assetName: string;
  displayName: string;
  prettyName: string;
  isAi: boolean;
}

export interface TryModeCatalog {
  releaseTitle: string;
  releaseUrl: string;
  publishedAt: string | null;
  maps: OnlineMap[];
}

export interface DetectionResult {
  path: string | null;
  source: DetectionSource | null;
  details: string;
}

export interface ActionResult {
  settings: AppSettings;
  message: string;
}

export interface DetectResultResponse {
  settings: AppSettings;
  detection: DetectionResult;
}

export interface MapInstallFinishedPayload {
  success: boolean;
  message: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  canAutoInstall: boolean;
  releaseNotes: string | null;
  releaseUrl: string;
  publishedAt: string | null;
}

export interface UpdateProgressEvent {
  stage: 'downloading' | 'installing';
  downloaded: number;
  total: number | null;
}

export interface DialogState {
  show: boolean;
  /** Label of the confirm button. Set only when the dialog asks for confirmation. */
  confirmLabel?: string;
  isLoading?: boolean;
  title: string;
  message: string;
  callback?: () => void;
}

export interface ToastMessage {
  id: number;
  title: string;
  message: string;
}

export interface InstallingMapInfo {
  slotName: string;
  prettyName: string;
}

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
  showMoreSettings: boolean;
  skipHeroesPathCheck: boolean;
  showStormMapGeneratorDescription: boolean;
  showMapInstallDescription: boolean;
  showConfirmDeletedMap: boolean;
  installedMaps: string[];
  activeStormMapGeneratorWindows: string[];
  platform: Platform;
  mapFilterText: string;
}

export type BooleanSettingKey =
  | 'showStormMapGenerator'
  | 'showMoreSettings'
  | 'skipHeroesPathCheck'
  | 'showStormMapGeneratorDescription'
  | 'showMapInstallDescription'
  | 'showConfirmDeletedMap';

export interface SettingsPatch {
  showStormMapGenerator?: boolean;
  showMoreSettings?: boolean;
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
  relativeDir: string;
  fileName: string;
  description: MapSlotDescription;
}

export interface TryModeReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
}

export interface TryModeRelease {
  name: string | null;
  tag_name: string;
  published_at: string | null;
  html_url: string;
  assets: TryModeReleaseAsset[];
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
  withYesNo: boolean;
  isLoading?: boolean;
  title: string;
  message: string;
  callback?: () => void;
}

export interface InstallingMapInfo {
  slotName: string;
  prettyName: string;
}

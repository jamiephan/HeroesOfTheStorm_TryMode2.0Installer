import type { DetectionSource, TryModeReleaseAsset } from '../types';

export function isAiMapAsset(assetName: string): boolean {
  return assetName.toLowerCase().endsWith('.ai.stormmap');
}

export function formatMapDisplayName(assetName: string): string {
  return assetName
    .replace(/\.stormmap$/i, '')
    .replace(/\.s(?=\.|$)/g, "'s")
    .replace(/\.AI$/i, '')
    .replace(/\./g, ' ');
}

export function formatMapPrettyName(assetName: string): string {
  const base = formatMapDisplayName(assetName);
  return isAiMapAsset(assetName) ? `${base} (AI)` : base;
}

export function filterMapAssets(
  assets: TryModeReleaseAsset[],
  filterText: string,
): TryModeReleaseAsset[] {
  const normalizedQuery = filterText.toLowerCase().replace(/[. ()]/g, '');
  if (!normalizedQuery) {
    return assets;
  }
  return assets.filter((asset) =>
    asset.name.toLowerCase().replace(/[.]/g, '').includes(normalizedQuery),
  );
}

const RELATIVE_TIME_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 24 * 60 * 60 * 1000 * 365],
  ['month', (24 * 60 * 60 * 1000 * 365) / 12],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
  ['second', 1000],
];

export function formatRelativeTime(
  isoDate: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!isoDate) {
    return '';
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  const diff = parsed.getTime() - now.getTime();
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  for (const [unit, ms] of RELATIVE_TIME_UNITS) {
    if (Math.abs(diff) >= ms || unit === 'second') {
      return rtf.format(Math.round(diff / ms), unit);
    }
  }
  return '';
}

export function formatDetectionSource(source: DetectionSource | null): string | null {
  switch (source) {
    case 'agentApi':
      return 'Battle.net Agent API';
    case 'productDb':
      return 'Battle.net product.db';
    case 'windowsRegistry':
      return 'Windows Registry';
    case 'battleNetConfig':
      return 'Battle.net Config';
    case 'defaultPath':
      return 'Default Folder';
    default:
      return null;
  }
}

export function extractFileName(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}

export function isSupportedMapFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return lower.endsWith('.stormmap') || lower.endsWith('.sc2map');
}

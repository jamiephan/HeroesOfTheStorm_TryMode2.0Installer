import type { AppSettings, DetectionSource, MapSlot, OnlineMap, SlotView } from '../types';

export function filterOnlineMaps(maps: OnlineMap[], filterText: string): OnlineMap[] {
  const normalizedQuery = filterText.toLowerCase().replace(/[. ()]/g, '');
  if (!normalizedQuery) {
    return maps;
  }
  return maps.filter((map) =>
    map.assetName.toLowerCase().replace(/[.]/g, '').includes(normalizedQuery),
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

/** Joins map slots with their installed / generator-open state from settings. */
export function toSlotViews(slots: MapSlot[], settings: AppSettings | null): SlotView[] {
  const installed = new Set(settings?.installedMaps ?? []);
  const open = new Set(settings?.activeStormMapGeneratorWindows ?? []);
  return slots.map((slot) => ({
    ...slot,
    installed: installed.has(slot.id),
    generatorOpen: open.has(slot.id),
  }));
}

/** Keeps the newer of two settings snapshots by revision. */
export function newerSettings(current: AppSettings | null, incoming: AppSettings): AppSettings {
  return current && current.revision >= incoming.revision ? current : incoming;
}

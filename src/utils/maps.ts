import Fuse from 'fuse.js';
import type { AppSettings, MapSlot, OnlineMap, SlotView } from '../types';

/** Lowercase words without punctuation, which also removes Fuse's search operators. */
function toSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Searchable name followed by its initials, e.g. `battlefield of eternity boe`. */
function toSearchableName(map: OnlineMap): string {
  const initials = toSearchText(map.displayName)
    .split(' ')
    .map((word) => word.charAt(0))
    .join('');
  return `${toSearchText(map.prettyName)} ${initials}`;
}

/** Maps matching every word of the search, in any order and allowing typos, best match first. */
export function filterOnlineMaps(maps: OnlineMap[], filterText: string): OnlineMap[] {
  const query = toSearchText(filterText);
  if (!query) {
    return maps;
  }
  const fuse = new Fuse(maps, {
    keys: [{ name: 'name', getFn: toSearchableName }],
    // Higher values start matching unrelated maps, such as Volskaya Foundry for "bay".
    threshold: 0.3,
    ignoreLocation: true,
    // Matches each word separately.
    useExtendedSearch: true,
  });
  return fuse.search(query).map(({ item }) => item);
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
  locale: string,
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
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  for (const [unit, ms] of RELATIVE_TIME_UNITS) {
    if (Math.abs(diff) >= ms || unit === 'second') {
      return rtf.format(Math.round(diff / ms), unit);
    }
  }
  return '';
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

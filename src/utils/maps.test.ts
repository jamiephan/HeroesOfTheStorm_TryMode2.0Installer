import { describe, expect, it } from 'vite-plus/test';
import type { AppSettings, MapSlot, OnlineMap } from '../types';
import {
  extractFileName,
  filterOnlineMaps,
  formatDetectionSource,
  formatRelativeTime,
  newerSettings,
  toSlotViews,
} from './maps';

function onlineMap(assetName: string): OnlineMap {
  return { assetName, displayName: assetName, prettyName: assetName, isAi: false };
}

function settings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    appName: 'Try Mode 2.0 Installer',
    heroesPath: null,
    heroesPathSource: null,
    showStormMapGenerator: true,
    showMoreSettings: false,
    skipHeroesPathCheck: false,
    showStormMapGeneratorDescription: true,
    showMapInstallDescription: true,
    showConfirmDeletedMap: true,
    installedMaps: [],
    activeStormMapGeneratorWindows: [],
    platform: 'windows',
    mapFilterText: '',
    revision: 1,
    ...overrides,
  };
}

describe('map utilities', () => {
  it('filters online maps ignoring case, dots, spaces, and parentheses', () => {
    const maps = [
      onlineMap('Alterac.Pass.stormmap'),
      onlineMap('Alterac.Pass.AI.stormmap'),
      onlineMap('Cursed.Hollow.stormmap'),
    ];

    expect(filterOnlineMaps(maps, '')).toHaveLength(3);
    expect(filterOnlineMaps(maps, 'alterac pass')).toHaveLength(2);
    expect(filterOnlineMaps(maps, '(ai)')).toEqual([maps[1]]);
    expect(filterOnlineMaps(maps, 'cursed')).toEqual([maps[2]]);
  });

  it('formats relative times safely', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    expect(formatRelativeTime('2026-12-14T12:00:00Z', now)).toBe('2 days ago');
    expect(formatRelativeTime('2026-12-16T11:00:00Z', now)).toBe('1 hour ago');
    expect(formatRelativeTime(null, now)).toBe('');
    expect(formatRelativeTime('not-a-date', now)).toBe('');
  });

  it('formats detection sources for display badges', () => {
    expect(formatDetectionSource('agentApi')).toBe('Battle.net Agent API');
    expect(formatDetectionSource('productDb')).toBe('Battle.net product.db');
    expect(formatDetectionSource('windowsRegistry')).toBe('Windows Registry');
    expect(formatDetectionSource('battleNetConfig')).toBe('Battle.net Config');
    expect(formatDetectionSource('defaultPath')).toBe('Default Folder');
    expect(formatDetectionSource(null)).toBeNull();
  });

  it('extracts filenames from Windows and POSIX paths', () => {
    expect(extractFileName('C:\\Maps\\Custom.stormmap')).toBe('Custom.stormmap');
    expect(extractFileName('/tmp/maps/Test.SC2Map')).toBe('Test.SC2Map');
  });

  it('joins slots with installed and generator-open state', () => {
    const slots: MapSlot[] = [
      { id: 'trymode', name: 'Try Mode', description: { text: '', inGamePath: null } },
      { id: 'beginner', name: 'Beginner', description: { text: '', inGamePath: null } },
    ];
    const views = toSlotViews(
      slots,
      settings({ installedMaps: ['beginner'], activeStormMapGeneratorWindows: ['trymode'] }),
    );
    expect(views.map((v) => [v.id, v.installed, v.generatorOpen])).toEqual([
      ['trymode', false, true],
      ['beginner', true, false],
    ]);
    expect(toSlotViews(slots, null).every((v) => !v.installed && !v.generatorOpen)).toBe(true);
  });

  it('keeps the settings snapshot with the higher revision', () => {
    const older = settings({ revision: 3, mapFilterText: 'old' });
    const newer = settings({ revision: 4, mapFilterText: 'new' });
    expect(newerSettings(null, older)).toBe(older);
    expect(newerSettings(older, newer)).toBe(newer);
    expect(newerSettings(newer, older)).toBe(newer);
    expect(newerSettings(newer, settings({ revision: 4 }))).toBe(newer);
  });
});

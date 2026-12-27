import { describe, expect, it } from 'vite-plus/test';
import type { AppSettings, MapSlot, OnlineMap } from '../types';
import {
  extractFileName,
  filterOnlineMaps,
  formatRelativeTime,
  newerSettings,
  toSlotViews,
} from './maps';

function onlineMap(displayName: string, isAi = false): OnlineMap {
  return {
    assetName: `${displayName.replace(/[' ]/g, '.')}${isAi ? '.AI' : ''}.stormmap`,
    displayName,
    prettyName: isAi ? `${displayName} (AI)` : displayName,
    isAi,
  };
}

function settings(overrides: Partial<AppSettings> = {}): AppSettings {
  return {
    appName: 'Try Mode 2.0 Installer',
    heroesPath: null,
    heroesPathSource: null,
    showStormMapGenerator: true,
    skipHeroesPathCheck: false,
    showConfirmDeletedMap: true,
    installedMaps: [],
    activeStormMapGeneratorWindows: [],
    platform: 'windows',
    mapFilterText: '',
    language: 'enus',
    revision: 1,
    ...overrides,
  };
}

describe('map utilities', () => {
  describe('map search', () => {
    const maps = [
      onlineMap('Alterac Pass', true),
      onlineMap('Alterac Pass'),
      onlineMap('Battlefield of Eternity'),
      onlineMap("Blackheart's Bay"),
      onlineMap('Cursed Hollow', true),
      onlineMap('Cursed Hollow'),
      onlineMap('Sky Temple'),
      onlineMap('Volskaya Foundry'),
    ];
    const search = (text: string) =>
      filterOnlineMaps(maps, text)
        .map((map) => map.prettyName)
        .toSorted();

    it.each(['', '  ', '()'])('keeps every map in order for "%s"', (text) => {
      expect(filterOnlineMaps(maps, text)).toEqual(maps);
    });

    it.each([
      ['ignores case', 'ALTERAC pass', ['Alterac Pass', 'Alterac Pass (AI)']],
      ['ignores parentheses', '(ai)', ['Alterac Pass (AI)', 'Cursed Hollow (AI)']],
      ['accepts an apostrophe', "blackheart's", ["Blackheart's Bay"]],
      ['accepts a missing apostrophe', 'blackhearts bay', ["Blackheart's Bay"]],
      ['accepts missing spaces', 'skytemple', ['Sky Temple']],
      ['accepts words in any order', 'hollow cursed', ['Cursed Hollow', 'Cursed Hollow (AI)']],
      ['accepts separated words', 'cursed ai', ['Cursed Hollow (AI)']],
      ['accepts a wrong letter', 'curzed', ['Cursed Hollow', 'Cursed Hollow (AI)']],
      ['accepts a missing letter', 'volskya', ['Volskaya Foundry']],
      ['accepts initials', 'boe', ['Battlefield of Eternity']],
      ['accepts initials with a word', 'ch ai', ['Cursed Hollow (AI)']],
      ['ignores search operators', '!cursed', ['Cursed Hollow', 'Cursed Hollow (AI)']],
      ['keeps short words exact', 'bay', ["Blackheart's Bay"]],
      ['ignores the file extension', 'stormmap', []],
      ['rejects unrelated text', 'NoSuchMap', []],
    ])('%s', (_, text, expected) => {
      expect(search(text)).toEqual(expected);
    });
  });

  it('formats relative times safely', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    expect(formatRelativeTime('2026-12-14T12:00:00Z', 'en', now)).toBe('2 days ago');
    expect(formatRelativeTime('2026-12-16T11:00:00Z', 'en', now)).toBe('1 hour ago');
    expect(formatRelativeTime('2026-12-14T12:00:00Z', 'es', now)).toBe('anteayer');
    expect(formatRelativeTime(null, 'en', now)).toBe('');
    expect(formatRelativeTime('not-a-date', 'en', now)).toBe('');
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

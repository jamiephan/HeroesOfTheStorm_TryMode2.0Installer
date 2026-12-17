import { describe, expect, it } from 'vite-plus/test';
import {
  extractFileName,
  filterMapAssets,
  formatDetectionSource,
  formatMapDisplayName,
  formatMapPrettyName,
  formatRelativeTime,
  isAiMapAsset,
  isSupportedMapFile,
} from './maps';

describe('map utilities', () => {
  it('formats map asset display and pretty names including AI and possessives', () => {
    expect(formatMapDisplayName('Alterac.Pass.stormmap')).toBe('Alterac Pass');
    expect(formatMapPrettyName('Alterac.Pass.stormmap')).toBe('Alterac Pass');
    expect(isAiMapAsset('Alterac.Pass.stormmap')).toBe(false);

    expect(formatMapDisplayName('Blackheart.s.Bay.AI.stormmap')).toBe("Blackheart's Bay");
    expect(formatMapPrettyName('Blackheart.s.Bay.AI.stormmap')).toBe("Blackheart's Bay (AI)");
    expect(isAiMapAsset('Blackheart.s.Bay.AI.stormmap')).toBe(true);
  });

  it('filters map assets ignoring case, dots, spaces, and parentheses', () => {
    const assets = [
      { name: 'Alterac.Pass.stormmap', browser_download_url: 'https://example.com/1' },
      { name: 'Alterac.Pass.AI.stormmap', browser_download_url: 'https://example.com/2' },
      { name: 'Cursed.Hollow.stormmap', browser_download_url: 'https://example.com/3' },
    ];

    expect(filterMapAssets(assets, '')).toHaveLength(3);
    expect(filterMapAssets(assets, 'alterac pass')).toHaveLength(2);
    expect(filterMapAssets(assets, '(ai)')).toEqual([assets[1]]);
    expect(filterMapAssets(assets, 'cursed')).toEqual([assets[2]]);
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

  it('extracts filenames and validates supported map extensions', () => {
    expect(extractFileName('C:\\Maps\\Custom.stormmap')).toBe('Custom.stormmap');
    expect(extractFileName('/tmp/maps/Test.SC2Map')).toBe('Test.SC2Map');

    expect(isSupportedMapFile('C:\\Maps\\Custom.stormmap')).toBe(true);
    expect(isSupportedMapFile('/tmp/Test.SC2Map')).toBe(true);
    expect(isSupportedMapFile('/tmp/readme.txt')).toBe(false);
    expect(isSupportedMapFile('/tmp/installer.exe')).toBe(false);
  });
});

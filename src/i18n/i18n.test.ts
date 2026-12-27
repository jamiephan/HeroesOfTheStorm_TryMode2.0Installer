import { describe, expect, it } from 'vite-plus/test';
import { CATALOGS, LANGUAGES, languageFromTag } from '.';

type Catalog = { [key: string]: string | Catalog };

/** Maps every flattened key to its placeholders and tags. */
function shape(catalog: Catalog, prefix = ''): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(catalog).flatMap(([key, value]) =>
      typeof value === 'string'
        ? [[`${prefix}${key}`, (value.match(/\{\{\w+\}\}|<\/?\w+>/g) ?? []).toSorted()]]
        : Object.entries(shape(value, `${prefix}${key}.`)),
    ),
  );
}

describe('translations', () => {
  it.each(Object.entries(CATALOGS))(
    '%s has the same keys, placeholders, and tags',
    (_, catalog) => {
      expect(shape(catalog)).toEqual(shape(CATALOGS.enus));
    },
  );

  it.each(Object.values(LANGUAGES))('$tag is a tag Intl accepts', ({ tag }) => {
    expect(Intl.getCanonicalLocales(tag)).toEqual([tag]);
  });

  it.each([
    ['ko-KR', 'kokr'],
    ['zh-TW', 'zhtw'],
    ['en-GB', 'enus'],
    ['ja-JP', 'enus'],
  ])('resolves the browser language %s to %s', (tag, expected) => {
    expect(languageFromTag(tag)).toBe(expected);
  });
});

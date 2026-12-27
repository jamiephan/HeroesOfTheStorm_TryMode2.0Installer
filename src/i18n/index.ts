import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../types';
import dede from './dede.json';
import enus from './enus.json';
import eses from './eses.json';
import esmx from './esmx.json';
import frfr from './frfr.json';
import itit from './itit.json';
import kokr from './kokr.json';
import plpl from './plpl.json';
import ptbr from './ptbr.json';
import ruru from './ruru.json';
import zhcn from './zhcn.json';
import zhtw from './zhtw.json';

/**
 * Languages of Heroes of the Storm, keyed by the game's locale code, in the order shown. Each has
 * its name in its own language and the standard tag that browser APIs need (`dede` is not one).
 */
export const LANGUAGES: Record<Language, { name: string; tag: string }> = {
  dede: { name: 'Deutsch', tag: 'de' },
  enus: { name: 'English', tag: 'en' },
  eses: { name: 'Español (España)', tag: 'es-ES' },
  esmx: { name: 'Español (Latinoamérica)', tag: 'es-MX' },
  frfr: { name: 'Français', tag: 'fr' },
  itit: { name: 'Italiano', tag: 'it' },
  plpl: { name: 'Polski', tag: 'pl' },
  ptbr: { name: 'Português (Brasil)', tag: 'pt-BR' },
  ruru: { name: 'Русский', tag: 'ru' },
  kokr: { name: '한국어', tag: 'ko' },
  zhcn: { name: '简体中文', tag: 'zh-CN' },
  zhtw: { name: '繁體中文', tag: 'zh-TW' },
};

export const CATALOGS: Record<Language, typeof enus> = {
  dede,
  enus,
  eses,
  esmx,
  frfr,
  itit,
  kokr,
  plpl,
  ptbr,
  ruru,
  zhcn,
  zhtw,
};

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof enus };
  }
}

/** Standard language tag of the current language, for `lang` attributes and `Intl`. */
export function currentLanguageTag(): string {
  return LANGUAGES[i18n.language as Language].tag;
}

/** Language for a browser tag such as `ko-KR`; English when unsupported. */
export function languageFromTag(tag: string): Language {
  const codes = Object.keys(LANGUAGES) as Language[];
  return (
    codes.find((code) => LANGUAGES[code].tag === tag) ??
    codes.find((code) => LANGUAGES[code].tag === tag.split('-')[0]) ??
    'enus'
  );
}

i18n.on('languageChanged', () => {
  document.documentElement.lang = currentLanguageTag();
});

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(
    Object.entries(CATALOGS).map(([language, translation]) => [language, { translation }]),
  ),
  // Until the saved language arrives from the backend.
  lng: languageFromTag(navigator.language),
  fallbackLng: 'enus',
  initAsync: false,
  // React already escapes values.
  interpolation: { escapeValue: false },
});

export default i18n;

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../types';
import de from './de.json';
import en from './en.json';
import esES from './es-ES.json';
import esMX from './es-MX.json';
import fr from './fr.json';
import it from './it.json';
import ko from './ko.json';
import pl from './pl.json';
import ptBR from './pt-BR.json';
import ru from './ru.json';
import zhCN from './zh-CN.json';
import zhTW from './zh-TW.json';

/** Languages of Heroes of the Storm, each named in its own language, in the order shown. */
export const LANGUAGES: Record<Language, string> = {
  de: 'Deutsch',
  en: 'English',
  'es-ES': 'Español (España)',
  'es-MX': 'Español (Latinoamérica)',
  fr: 'Français',
  it: 'Italiano',
  pl: 'Polski',
  'pt-BR': 'Português (Brasil)',
  ru: 'Русский',
  ko: '한국어',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
};

export const CATALOGS: Record<Language, typeof en> = {
  de,
  en,
  'es-ES': esES,
  'es-MX': esMX,
  fr,
  it,
  ko,
  pl,
  'pt-BR': ptBR,
  ru,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
};

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
});

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(
    Object.entries(CATALOGS).map(([language, translation]) => [language, { translation }]),
  ),
  // Until the saved language arrives from the backend.
  lng: navigator.language,
  fallbackLng: 'en',
  initAsync: false,
  // React already escapes values.
  interpolation: { escapeValue: false },
});

export default i18n;

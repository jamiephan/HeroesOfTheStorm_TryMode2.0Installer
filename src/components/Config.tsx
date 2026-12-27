import type { ReactNode } from 'react';
import { Form, InputGroup, ListGroup } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { useGlobalContext } from '../context/GlobalContext';
import { LANGUAGES } from '../i18n';
import type { BooleanSettingKey, Language } from '../types';
import IconButton from './shared/IconButton';
import IconOnlyButton from './shared/IconOnlyButton';
import { IconFolderOpen, IconLaunch, IconRefresh } from './shared/Icons';

const SWITCH_SETTINGS: BooleanSettingKey[] = [
  'showStormMapGenerator',
  'showConfirmDeletedMap',
  'skipHeroesPathCheck',
];

interface PreferenceRowProps {
  controlId: string;
  title: string;
  description: string;
  children: ReactNode;
}

/** One preference: its label and description, with the control on the right. */
function PreferenceRow({ controlId, title, description, children }: PreferenceRowProps) {
  return (
    <ListGroup.Item className="d-flex align-items-center justify-content-between gap-3 px-0 bg-transparent">
      <label htmlFor={controlId} className="flex-grow-1">
        <span className="d-block">{title}</span>
        <span className="d-block small text-body-secondary">{description}</span>
      </label>
      {children}
    </ListGroup.Item>
  );
}

export default function Config() {
  const { t } = useTranslation();
  const { state, updateSettings, pickHeroesFolder, redetectHeroesPath, openFolder } =
    useGlobalContext();
  const settings = state.settings;
  const heroesPath = settings?.heroesPath;

  return (
    <>
      <section className="mb-4" aria-labelledby="settings-game-folder-heading">
        <h6 id="settings-game-folder-heading" className="small text-uppercase text-body-secondary">
          {t('settings.game')}
        </h6>

        <Form.Group controlId="settings-heroes-path">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <Form.Label className="mb-0">{t('settings.installationFolder')}</Form.Label>
            <IconButton
              variant="link"
              className="p-0"
              disabled={state.isRedetectingHeroesPath}
              onClick={() => void redetectHeroesPath()}
              icon={<IconRefresh />}
            >
              {t('common.autoDetect')}
            </IconButton>
          </div>
          <InputGroup>
            <Form.Control
              readOnly
              value={heroesPath ?? t('settings.notConfigured')}
              title={heroesPath ?? undefined}
            />
            <IconOnlyButton
              variant="primary"
              label={t('common.browse')}
              onClick={() => void pickHeroesFolder()}
              icon={<IconFolderOpen />}
            />
            {heroesPath && (
              <IconOnlyButton
                variant="dark"
                label={t('settings.openFolder')}
                onClick={() => void openFolder(heroesPath)}
                icon={<IconLaunch />}
              />
            )}
          </InputGroup>
        </Form.Group>
      </section>

      <section aria-labelledby="settings-preferences-heading">
        <h6 id="settings-preferences-heading" className="small text-uppercase text-body-secondary">
          {t('settings.preferences')}
        </h6>

        <ListGroup variant="flush">
          <PreferenceRow
            controlId="setting-language"
            title={t('settings.language.title')}
            description={t('settings.language.description')}
          >
            {/* Bootstrap's dark variant gives the select a light arrow. */}
            <div data-bs-theme="dark" className="flex-shrink-0">
              <Form.Select
                id="setting-language"
                className="w-auto"
                aria-label={t('settings.language.title')}
                value={settings?.language ?? 'enus'}
                onChange={(e) => void updateSettings({ language: e.target.value as Language })}
              >
                {Object.entries(LANGUAGES).map(([code, { name, tag }]) => (
                  <option key={code} value={code} lang={tag}>
                    {name}
                  </option>
                ))}
              </Form.Select>
            </div>
          </PreferenceRow>
          {SWITCH_SETTINGS.map((key) => {
            const checked = Boolean(settings?.[key]);
            const inputId = `setting-switch-${key}`;
            const title = t(`settings.${key}.title`);

            return (
              <PreferenceRow
                key={key}
                controlId={inputId}
                title={title}
                description={t(`settings.${key}.description`)}
              >
                <Form.Check
                  type="switch"
                  role="switch"
                  id={inputId}
                  className="mb-0 flex-shrink-0"
                  checked={checked}
                  aria-label={title}
                  onChange={() => {
                    void updateSettings({ [key]: !checked });
                  }}
                />
              </PreferenceRow>
            );
          })}
        </ListGroup>
      </section>
    </>
  );
}

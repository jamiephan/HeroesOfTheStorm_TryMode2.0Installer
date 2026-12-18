import { Button, Form } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import type { BooleanSettingKey } from '../types';
import { IconFolderOpen, IconLaunch, IconRefresh, IconTerminal } from './shared/Icons';
import OpenFolderButton from './shared/OpenFolderButton';

interface PreferenceItem {
  key: BooleanSettingKey;
  title: string;
  description: string;
}

const PREFERENCE_ITEMS: PreferenceItem[] = [
  {
    key: 'showStormMapGenerator',
    title: 'Storm Map Generator',
    description: 'Show the Storm Map Generator section on the main screen.',
  },
  {
    key: 'showConfirmDeletedMap',
    title: 'Confirm map changes',
    description: 'Ask before deleting or overwriting installed maps.',
  },
  {
    key: 'showMapInstallDescription',
    title: 'Download & install tips',
    description: 'Show the help banner above the map list.',
  },
  {
    key: 'showStormMapGeneratorDescription',
    title: 'Map generator tips',
    description: 'Show the help banner above Storm Map Generator.',
  },
  {
    key: 'skipHeroesPathCheck',
    title: 'Skip folder validation',
    description: 'Allow selecting any folder without checking game files.',
  },
];

export default function Config() {
  const { state, updateSettings, pickHeroesFolder, redetectHeroesPath, openDevtools } =
    useGlobalContext();
  const settings = state.settings;

  return (
    <>
      <section className="settings-section" aria-labelledby="settings-game-folder-heading">
        <h6 id="settings-game-folder-heading" className="settings-section-title">
          Heroes of the Storm
        </h6>

        <div className="mb-2">
          <span className="fw-medium">Installation Folder</span>
        </div>

        <div
          className={`settings-path-box mb-2 ${
            settings?.heroesPath ? '' : 'text-body-secondary fst-italic'
          }`.trim()}
        >
          {settings?.heroesPath ?? 'Not configured'}
        </div>

        <div className="d-flex flex-wrap gap-2">
          <Button
            variant="light"
            size="sm"
            className="d-inline-flex align-items-center gap-1"
            onClick={() => void pickHeroesFolder()}
          >
            <IconFolderOpen size={16} />
            <span>Browse</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="d-inline-flex align-items-center gap-1"
            disabled={state.isRedetectingHeroesPath}
            onClick={() => void redetectHeroesPath()}
          >
            <IconRefresh size={16} />
            <span>Auto-Detect</span>
          </Button>
          {settings?.heroesPath && (
            <OpenFolderButton
              variant="outline-light"
              size="sm"
              className="d-inline-flex align-items-center gap-1"
              path={settings.heroesPath}
            >
              <IconLaunch size={16} />
              <span>Open Folder</span>
            </OpenFolderButton>
          )}
        </div>
      </section>

      <section className="settings-section" aria-labelledby="settings-preferences-heading">
        <h6 id="settings-preferences-heading" className="settings-section-title">
          Preferences
        </h6>

        <div className="settings-list">
          {PREFERENCE_ITEMS.map((item) => {
            const checked = Boolean(settings?.[item.key]);
            const inputId = `setting-switch-${item.key}`;

            return (
              <div key={item.key} className="settings-row">
                <label htmlFor={inputId} className="settings-row-label">
                  <span className="settings-row-title">{item.title}</span>
                  <span className="settings-row-description">{item.description}</span>
                </label>
                <Form.Check
                  type="switch"
                  role="switch"
                  id={inputId}
                  className="mb-0 flex-shrink-0"
                  checked={checked}
                  aria-label={item.title}
                  onChange={() => {
                    void updateSettings({ [item.key]: !checked });
                  }}
                />
              </div>
            );
          })}
        </div>

        <section className="settings-section" aria-labelledby="settings-developer-heading">
          <h6 id="settings-developer-heading" className="settings-section-title">
            Developer
          </h6>

          <div className="settings-list">
            <div className="settings-row">
              <div className="settings-row-label">
                <span className="settings-row-title">Developer Tools</span>
                <span className="settings-row-description">
                  Open the WebView inspector to debug UI or network issues.
                </span>
              </div>
              <Button
                variant="outline-light"
                size="sm"
                className="d-inline-flex align-items-center gap-1 flex-shrink-0"
                onClick={() => void openDevtools()}
              >
                <IconTerminal size={16} />
                <span>Open DevTools</span>
              </Button>
            </div>
          </div>
        </section>
      </section>
    </>
  );
}

import { Button, Form, InputGroup, ListGroup } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import type { BooleanSettingKey } from '../types';
import IconButton from './shared/IconButton';
import { IconFolderOpen, IconLaunch, IconRefresh } from './shared/Icons';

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
    description: 'Ask before deleting or replacing installed maps.',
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
  const { state, updateSettings, pickHeroesFolder, redetectHeroesPath, openFolder } =
    useGlobalContext();
  const settings = state.settings;
  const heroesPath = settings?.heroesPath;

  return (
    <>
      <section className="mb-4" aria-labelledby="settings-game-folder-heading">
        <h6 id="settings-game-folder-heading" className="small text-uppercase text-body-secondary">
          Heroes of the Storm
        </h6>

        <Form.Group controlId="settings-heroes-path">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <Form.Label className="mb-0">Installation Folder</Form.Label>
            <IconButton
              variant="link"
              className="p-0"
              disabled={state.isRedetectingHeroesPath}
              onClick={() => void redetectHeroesPath()}
              icon={<IconRefresh />}
            >
              Auto-Detect
            </IconButton>
          </div>
          <InputGroup>
            <Form.Control
              readOnly
              value={heroesPath ?? 'Not configured'}
              title={heroesPath ?? undefined}
            />
            <Button
              variant="primary"
              aria-label="Browse"
              title="Browse"
              className="d-inline-flex align-items-center"
              onClick={() => void pickHeroesFolder()}
            >
              <IconFolderOpen />
            </Button>
            {heroesPath && (
              <Button
                variant="primary"
                aria-label="Open Folder"
                title="Open Folder"
                className="d-inline-flex align-items-center border-start border-1 border-dark"
                onClick={() => void openFolder(heroesPath)}
              >
                <IconLaunch />
              </Button>
            )}
          </InputGroup>
        </Form.Group>
      </section>

      <section aria-labelledby="settings-preferences-heading">
        <h6 id="settings-preferences-heading" className="small text-uppercase text-body-secondary">
          Preferences
        </h6>

        <ListGroup variant="flush">
          {PREFERENCE_ITEMS.map((item) => {
            const checked = Boolean(settings?.[item.key]);
            const inputId = `setting-switch-${item.key}`;

            return (
              <ListGroup.Item
                key={item.key}
                className="d-flex align-items-center justify-content-between gap-3 px-0 bg-transparent"
              >
                <label htmlFor={inputId} className="flex-grow-1">
                  <span className="d-block">{item.title}</span>
                  <span className="d-block small text-body-secondary">{item.description}</span>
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
              </ListGroup.Item>
            );
          })}
        </ListGroup>
      </section>
    </>
  );
}

import { Button, Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import { formatDetectionSource } from '../utils/maps';
import ConfigEntry from './shared/ConfigEntry';
import { IconChevronDown, IconChevronUp, IconFolderOpen, IconRefresh } from './shared/Icons';

export default function Config() {
  const { state, updateSettings, pickHeroesFolder, redetectHeroesPath } = useGlobalContext();
  const settings = state.settings;

  return (
    <>
      <Table responsive>
        <thead>
          <tr>
            <th>Key</th>
            <th>Description</th>
            <th>Value</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <ConfigEntry
            description="The path of Heroes of the Storm."
            settingKey="heroesPath"
            required
            type="custom"
            valueDisplay={settings?.heroesPath ?? 'Not configured'}
            badgeText={formatDetectionSource(settings?.heroesPathSource ?? null)}
            customActions={[
              {
                text: 'Modify',
                icon: <IconFolderOpen />,
                action: () => {
                  void pickHeroesFolder();
                },
              },
              {
                text: 'Auto-Detect',
                variant: 'secondary',
                icon: <IconRefresh />,
                action: () => {
                  void redetectHeroesPath();
                },
              },
            ]}
          />

          <ConfigEntry
            description="Show the Storm Map Generator Config Section."
            settingKey="showStormMapGenerator"
          />

          {settings?.showMoreSettings && (
            <>
              <ConfigEntry
                description="Skip the check for selecting Heroes of the Storm Path."
                settingKey="skipHeroesPathCheck"
              />
              <ConfigEntry
                description="Show the description box in the Storm Map Generator."
                settingKey="showStormMapGeneratorDescription"
              />
              <ConfigEntry
                description="Show the description box in the Map Install section."
                settingKey="showMapInstallDescription"
              />
              <ConfigEntry
                description="Shows a Confirm Dialog before delete/overriding current local maps."
                settingKey="showConfirmDeletedMap"
              />
            </>
          )}
        </tbody>
      </Table>

      <div style={{ overflow: 'auto' }}>
        <Button
          variant="secondary"
          className="d-inline-flex align-items-center gap-1"
          style={{ float: 'right' }}
          onClick={() =>
            void updateSettings({
              showMoreSettings: !settings?.showMoreSettings,
            })
          }
        >
          {settings?.showMoreSettings ? <IconChevronUp /> : <IconChevronDown />}
          <span>{settings?.showMoreSettings ? 'Less' : 'More'} Options</span>
        </Button>
      </div>
    </>
  );
}

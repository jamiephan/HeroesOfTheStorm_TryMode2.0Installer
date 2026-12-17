import { Alert, Button, Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import ExternalLink from './shared/ExternalLink';
import { IconClose, IconLaunch } from './shared/Icons';

export default function StormMapGenerator() {
  const { state, showDialog, updateSettings, openStormMapGenerator, closeStormMapGenerator } =
    useGlobalContext();

  const settings = state.settings;
  if (!settings) return null;

  return (
    <>
      {settings.showStormMapGeneratorDescription && (
        <Alert
          variant="dark"
          className="help-banner mb-3"
          dismissible
          onClose={() =>
            void updateSettings({
              showStormMapGeneratorDescription: false,
            })
          }
        >
          <p className="mb-0">
            This section allows you to generate your custom map from{' '}
            <ExternalLink href="https://stormmap.jamiephan.net/">Storm Map Generator</ExternalLink>{' '}
            (
            <ExternalLink href="https://github.com/jamiephan/HeroesOfTheStorm_StormMapGenerator">
              Source Code
            </ExternalLink>
            ) and install it directly to the game modes without manually downloading and installing
            it.
          </p>
        </Alert>
      )}
      <Table bordered hover responsive className="align-middle mb-0">
        <thead>
          <tr>
            {state.mapSlots.map((slot) => (
              <th key={slot.id} className="text-center">
                {slot.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {state.mapSlots.map((slot) => {
              const isOpen = settings.activeStormMapGeneratorWindows.includes(slot.id);
              return (
                <td key={slot.id} className="text-center">
                  {!isOpen ? (
                    <Button
                      variant="primary"
                      size="sm"
                      className="d-inline-flex align-items-center gap-1"
                      onClick={() => {
                        const launch = () => void openStormMapGenerator(slot.id);
                        if (
                          settings.installedMaps.includes(slot.id) &&
                          settings.showConfirmDeletedMap
                        ) {
                          showDialog(
                            `Confirm override custom ${slot.name}?`,
                            `Seems you have a custom ${slot.name} map. Launching Storm Map Generator and generating a map file will override the existing one. Do you wish to continue?`,
                            { withYesNo: true, callback: launch },
                          );
                        } else {
                          launch();
                        }
                      }}
                    >
                      <IconLaunch size={16} />
                      <span>Launch</span>
                    </Button>
                  ) : (
                    <Button
                      variant="danger"
                      size="sm"
                      className="d-inline-flex align-items-center gap-1"
                      onClick={() => void closeStormMapGenerator(slot.id)}
                    >
                      <IconClose size={16} />
                      <span>Force Close</span>
                    </Button>
                  )}
                </td>
              );
            })}
          </tr>
        </tbody>
      </Table>
    </>
  );
}

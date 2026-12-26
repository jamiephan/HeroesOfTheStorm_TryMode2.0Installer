import { Badge, Dropdown, OverlayTrigger, Table, Tooltip } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import IconButton from './shared/IconButton';
import InfoTooltip from './shared/InfoTooltip';
import { IconClose, IconFileUp, IconLaunch, IconPlay, IconTrash, IconWand } from './shared/Icons';

export default function SinglePlayerMaps() {
  const {
    state,
    slots,
    confirmReplaceMap,
    deleteInstalledMap,
    locateInstalledMap,
    launchInstalledMap,
    pickAndInstallMapFile,
    openStormMapGenerator,
    closeStormMapGenerator,
  } = useGlobalContext();

  const settings = state.settings;
  if (!settings) return null;

  const showGenerator = settings.showStormMapGenerator;

  return (
    <>
      <h2 className="h4 mb-3">Single Player Maps</h2>
      <Table hover className="align-middle mb-0">
        <thead>
          <tr>
            <th>Map</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => (
            <tr key={slot.id}>
              <td className="text-nowrap">
                {slot.name}
                <InfoTooltip id={`map-slot-${slot.id}-tooltip`} label={`About ${slot.name}`}>
                  {slot.description.text}
                  {slot.description.inGamePath && (
                    <div className="mt-1">
                      Launch in game via: <b>{slot.description.inGamePath.join(' > ')}</b>
                    </div>
                  )}
                </InfoTooltip>
                {slot.installed ? (
                  <Badge bg="light" text="dark" className="ms-2">
                    Custom map
                  </Badge>
                ) : (
                  <Badge bg="dark" className="ms-2">
                    Official map
                  </Badge>
                )}
                {slot.generatorOpen && (
                  <Badge bg="info" className="ms-2">
                    Generator open
                  </Badge>
                )}
              </td>
              <td className="text-nowrap">
                <div className="d-flex justify-content-end gap-2">
                  {slot.installed && (
                    <IconButton
                      variant="secondary"
                      onClick={() => void launchInstalledMap(slot.id)}
                      icon={<IconPlay />}
                    >
                      Run
                    </IconButton>
                  )}
                  <Dropdown align="end">
                    <Dropdown.Toggle
                      variant="primary"
                      size="sm"
                      id={`map-slot-${slot.id}-manage`}
                      aria-label={`Manage ${slot.name}`}
                    >
                      Manage
                    </Dropdown.Toggle>
                    <Dropdown.Menu className="border border-1 border-primary">
                      <Dropdown.Item
                        onClick={() =>
                          confirmReplaceMap(
                            slot,
                            'the file you choose next',
                            () => void pickAndInstallMapFile(slot),
                          )
                        }
                      >
                        <IconFileUp className="me-2" />
                        Install Local Map File
                      </Dropdown.Item>
                      {showGenerator &&
                        (slot.generatorOpen ? (
                          <Dropdown.Item onClick={() => void closeStormMapGenerator(slot.id)}>
                            <IconClose className="me-2" />
                            Close Storm Map Generator
                          </Dropdown.Item>
                        ) : (
                          <OverlayTrigger
                            placement="left"
                            overlay={
                              <Tooltip id={`map-slot-${slot.id}-generator-tooltip`}>
                                Create your own version of this map. It is installed automatically.
                              </Tooltip>
                            }
                          >
                            <Dropdown.Item
                              onClick={() =>
                                confirmReplaceMap(
                                  slot,
                                  'the map you generate',
                                  () => void openStormMapGenerator(slot.id),
                                )
                              }
                            >
                              <IconWand className="me-2" />
                              Create with Storm Map Generator
                            </Dropdown.Item>
                          </OverlayTrigger>
                        ))}
                      {slot.installed && (
                        <>
                          <Dropdown.Divider />
                          <Dropdown.Item onClick={() => void locateInstalledMap(slot.id)}>
                            <IconLaunch className="me-2" />
                            Locate
                          </Dropdown.Item>
                          <Dropdown.Item
                            className="text-danger"
                            onClick={() => deleteInstalledMap(slot)}
                          >
                            <IconTrash className="me-2" />
                            Delete
                          </Dropdown.Item>
                        </>
                      )}
                    </Dropdown.Menu>
                  </Dropdown>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}

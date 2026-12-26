import { Badge, Dropdown, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import type { SlotView } from '../types';
import ActionMenu from './shared/ActionMenu';
import CustomMapBadge from './shared/CustomMapBadge';
import IconButton from './shared/IconButton';
import InfoTooltip from './shared/InfoTooltip';
import { IconClose, IconFileUp, IconLaunch, IconPlay, IconTrash, IconWand } from './shared/Icons';

export default function MapSlotRow({ slot }: { slot: SlotView }) {
  const {
    state,
    confirmReplaceMap,
    deleteInstalledMap,
    locateInstalledMap,
    launchInstalledMap,
    pickAndInstallMapFile,
    openStormMapGenerator,
    closeStormMapGenerator,
  } = useGlobalContext();

  return (
    <tr>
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
          <CustomMapBadge className="ms-2" />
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
          <ActionMenu
            id={`map-slot-${slot.id}-manage`}
            label={`Manage ${slot.name}`}
            toggle="Manage"
          >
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
            {state.settings?.showStormMapGenerator &&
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
                <Dropdown.Item className="text-danger" onClick={() => deleteInstalledMap(slot)}>
                  <IconTrash className="me-2" />
                  Delete
                </Dropdown.Item>
              </>
            )}
          </ActionMenu>
        </div>
      </td>
    </tr>
  );
}

import { Badge, Dropdown, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import type { OnlineMap } from '../types';
import ActionMenu from './shared/ActionMenu';
import CustomMapBadge from './shared/CustomMapBadge';
import IconButton from './shared/IconButton';
import { IconDownload, IconPlay } from './shared/Icons';

export default function OnlineMapRow({ map }: { map: OnlineMap }) {
  const { state, slots, confirmReplaceMap, installMapOnline, launchOnlineMap } = useGlobalContext();

  return (
    <tr>
      <td>
        <span>{map.displayName}</span>
        {map.isAi && (
          <Badge bg="light" text="dark" className="ms-2">
            AI players
          </Badge>
        )}
      </td>
      <td className="text-nowrap">
        <div className="d-flex justify-content-end gap-2">
          <OverlayTrigger
            placement="left"
            overlay={
              <Tooltip id={`run-${map.assetName}-tooltip`}>
                Play without installing. Some things, such as talents, may not load.
              </Tooltip>
            }
          >
            <IconButton
              variant="secondary"
              aria-label={`Run ${map.prettyName}`}
              onClick={() => void launchOnlineMap(map)}
              icon={<IconPlay />}
            >
              Run
            </IconButton>
          </OverlayTrigger>
          <ActionMenu
            id={`install-${map.assetName}`}
            label={`Install ${map.prettyName}`}
            disabled={state.installingMap !== null}
            toggle={
              <>
                <IconDownload className="me-1" />
                Install
              </>
            }
          >
            <Dropdown.Header>Install to</Dropdown.Header>
            {slots.map((slot) => (
              <Dropdown.Item
                key={slot.id}
                className="d-flex align-items-center justify-content-between gap-3"
                onClick={() =>
                  confirmReplaceMap(slot, map.prettyName, () => void installMapOnline(slot, map))
                }
              >
                {slot.name}
                {slot.installed && <CustomMapBadge />}
              </Dropdown.Item>
            ))}
          </ActionMenu>
        </div>
      </td>
    </tr>
  );
}

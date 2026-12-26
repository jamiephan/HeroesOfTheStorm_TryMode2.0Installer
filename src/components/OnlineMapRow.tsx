import { Badge, Dropdown, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { useGlobalContext } from '../context/GlobalContext';
import type { OnlineMap } from '../types';
import ActionMenu from './shared/ActionMenu';
import CustomMapBadge from './shared/CustomMapBadge';
import IconButton from './shared/IconButton';
import { IconDownload, IconPlay } from './shared/Icons';

export default function OnlineMapRow({ map }: { map: OnlineMap }) {
  const { t } = useTranslation();
  const { state, slots, confirmReplaceMap, installMapOnline, launchOnlineMap } = useGlobalContext();

  return (
    <tr>
      <td>
        <span>{map.displayName}</span>
        {map.isAi && (
          <Badge bg="light" text="dark" className="ms-2">
            {t('catalog.aiPlayers')}
          </Badge>
        )}
      </td>
      <td className="text-nowrap">
        <div className="d-flex justify-content-end gap-2">
          <OverlayTrigger
            placement="left"
            overlay={<Tooltip id={`run-${map.assetName}-tooltip`}>{t('catalog.runTip')}</Tooltip>}
          >
            <IconButton
              variant="secondary"
              aria-label={t('catalog.runMap', { name: map.prettyName })}
              onClick={() => void launchOnlineMap(map)}
              icon={<IconPlay />}
            >
              {t('common.run')}
            </IconButton>
          </OverlayTrigger>
          <ActionMenu
            id={`install-${map.assetName}`}
            label={t('catalog.installMap', { name: map.prettyName })}
            disabled={state.installingMap !== null}
            toggle={
              <>
                <IconDownload className="me-1" />
                {t('catalog.install')}
              </>
            }
          >
            <Dropdown.Header>{t('catalog.installTo')}</Dropdown.Header>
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

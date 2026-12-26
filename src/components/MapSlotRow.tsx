import { Badge, Dropdown, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { Trans, useTranslation } from 'react-i18next';
import { useGlobalContext } from '../context/GlobalContext';
import type { SlotView } from '../types';
import ActionMenu from './shared/ActionMenu';
import CustomMapBadge from './shared/CustomMapBadge';
import IconButton from './shared/IconButton';
import InfoTooltip from './shared/InfoTooltip';
import { IconClose, IconFileUp, IconLaunch, IconPlay, IconTrash, IconWand } from './shared/Icons';

export default function MapSlotRow({ slot }: { slot: SlotView }) {
  const { t } = useTranslation();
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
      <td>
        {slot.name}
        <InfoTooltip
          id={`map-slot-${slot.id}-tooltip`}
          label={t('slots.about', { name: slot.name })}
        >
          {slot.description.text}
          {slot.description.inGamePath && (
            <div className="mt-1">
              <Trans
                i18nKey="slots.launchVia"
                values={{ path: slot.description.inGamePath.join(' > ') }}
                components={{ b: <b /> }}
              />
            </div>
          )}
        </InfoTooltip>
        {slot.installed ? (
          <CustomMapBadge className="ms-2" />
        ) : (
          <Badge bg="dark" className="ms-2">
            {t('slots.officialMap')}
          </Badge>
        )}
        {slot.generatorOpen && (
          <Badge bg="info" className="ms-2">
            {t('slots.generatorOpen')}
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
              {t('common.run')}
            </IconButton>
          )}
          <ActionMenu
            id={`map-slot-${slot.id}-manage`}
            label={t('slots.manageSlot', { name: slot.name })}
            toggle={t('slots.manage')}
          >
            <Dropdown.Item
              onClick={() =>
                confirmReplaceMap(
                  slot,
                  t('replace.withChosenFile'),
                  () => void pickAndInstallMapFile(slot),
                )
              }
            >
              <IconFileUp className="me-2" />
              {t('slots.installLocal')}
            </Dropdown.Item>
            {state.settings?.showStormMapGenerator &&
              (slot.generatorOpen ? (
                <Dropdown.Item onClick={() => void closeStormMapGenerator(slot.id)}>
                  <IconClose className="me-2" />
                  {t('slots.closeGenerator')}
                </Dropdown.Item>
              ) : (
                <OverlayTrigger
                  placement="left"
                  overlay={
                    <Tooltip id={`map-slot-${slot.id}-generator-tooltip`}>
                      {t('slots.generatorTip')}
                    </Tooltip>
                  }
                >
                  <Dropdown.Item
                    onClick={() =>
                      confirmReplaceMap(
                        slot,
                        t('replace.withGenerated'),
                        () => void openStormMapGenerator(slot.id),
                      )
                    }
                  >
                    <IconWand className="me-2" />
                    {t('slots.openGenerator')}
                  </Dropdown.Item>
                </OverlayTrigger>
              ))}
            {slot.installed && (
              <>
                <Dropdown.Divider />
                <Dropdown.Item onClick={() => void locateInstalledMap(slot.id)}>
                  <IconLaunch className="me-2" />
                  {t('slots.locate')}
                </Dropdown.Item>
                <Dropdown.Item className="text-danger" onClick={() => deleteInstalledMap(slot)}>
                  <IconTrash className="me-2" />
                  {t('common.delete')}
                </Dropdown.Item>
              </>
            )}
          </ActionMenu>
        </div>
      </td>
    </tr>
  );
}

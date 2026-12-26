import { Alert } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { hasOpenModal, useGlobalContext } from '../context/GlobalContext';
import DragAndDropOverlay from './DragAndDropOverlay';
import MapTable from './MapTable';
import SettingsModal from './SettingsModal';
import SinglePlayerMaps from './SinglePlayerMaps';
import UpdateModal from './UpdateModal';
import AlertDialog from './shared/AlertDialog';
import Toasts from './shared/Toasts';
import IconButton from './shared/IconButton';
import { IconFolderOpen, IconRefresh, IconSettings } from './shared/Icons';

export default function Main() {
  const { t } = useTranslation();
  const { state, openSettingsModal, pickHeroesFolder, redetectHeroesPath } = useGlobalContext();
  const settings = state.settings;
  const dragEnabled = Boolean(settings?.heroesPath) && !hasOpenModal(state);

  return (
    <div className="main-body">
      <DragAndDropOverlay enabled={dragEnabled}>
        {settings && !settings.heroesPath && (
          <Alert variant="warning" className="mb-0 text-dark">
            <Alert.Heading>{t('setup.title')}</Alert.Heading>
            <p>{t('setup.message')}</p>
            <div className="d-flex flex-wrap gap-2">
              <IconButton variant="primary" onClick={openSettingsModal} icon={<IconSettings />}>
                {t('setup.openSettings')}
              </IconButton>
              <IconButton
                variant="dark"
                onClick={() => void pickHeroesFolder()}
                icon={<IconFolderOpen />}
              >
                {t('common.browse')}
              </IconButton>
              <IconButton
                variant="dark"
                disabled={state.isRedetectingHeroesPath}
                onClick={() => void redetectHeroesPath()}
                icon={<IconRefresh />}
              >
                {t('common.autoDetect')}
              </IconButton>
            </div>
          </Alert>
        )}
        {settings?.heroesPath && (
          <div className="d-flex flex-column gap-4">
            <section>
              <SinglePlayerMaps />
            </section>
            <section>
              <MapTable />
            </section>
          </div>
        )}
        <SettingsModal />
        <UpdateModal />
        <AlertDialog />
        <Toasts />
      </DragAndDropOverlay>
    </div>
  );
}

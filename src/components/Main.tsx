import { Alert, Button } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import DragAndDropOverlay from './DragAndDropOverlay';
import InstalledMaps from './InstalledMaps';
import MapTable from './MapTable';
import SettingsModal from './SettingsModal';
import StormMapGenerator from './StormMapGenerator';
import UpdateModal from './UpdateModal';
import AlertDialog from './shared/AlertDialog';
import { IconFolderOpen, IconRefresh, IconSettings } from './shared/Icons';

export default function Main() {
  const { state, openSettingsModal, pickHeroesFolder, redetectHeroesPath } = useGlobalContext();
  const settings = state.settings;

  const dragEnabled = Boolean(
    settings?.heroesPath &&
    !state.dialog.show &&
    !state.installingMap &&
    !state.settingsModalOpen &&
    !state.updateModalOpen,
  );

  return (
    <div style={{ paddingTop: '80px', paddingBottom: '40px' }} className="mainBody">
      <DragAndDropOverlay enabled={dragEnabled}>
        {settings && !settings.heroesPath && (
          <Alert variant="warning">
            <Alert.Heading>Heroes of the Storm Not Found</Alert.Heading>
            <p>
              Please configure your Heroes of the Storm installation folder in Settings before
              installing custom maps.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <Button
                variant="primary"
                className="d-inline-flex align-items-center gap-1"
                onClick={openSettingsModal}
              >
                <IconSettings />
                <span>Open Settings</span>
              </Button>
              <Button
                variant="secondary"
                className="d-inline-flex align-items-center gap-1"
                onClick={() => void pickHeroesFolder()}
              >
                <IconFolderOpen />
                <span>Select Folder</span>
              </Button>
              <Button
                variant="outline-light"
                className="d-inline-flex align-items-center gap-1"
                onClick={() => void redetectHeroesPath()}
              >
                <IconRefresh />
                <span>Auto-Detect</span>
              </Button>
            </div>
          </Alert>
        )}
        {settings?.heroesPath && (
          <>
            {settings.installedMaps.length > 0 && (
              <>
                <h3>Installed Maps</h3>
                <InstalledMaps />
              </>
            )}
            {settings.showStormMapGenerator && (
              <>
                <h3 className={settings.installedMaps.length > 0 ? 'mt-4' : undefined}>
                  Storm Map Generator
                </h3>
                <StormMapGenerator />
              </>
            )}
            <h3
              className={
                settings.installedMaps.length > 0 || settings.showStormMapGenerator
                  ? 'mt-4'
                  : undefined
              }
            >
              Download / Install
            </h3>
            <MapTable />
          </>
        )}
        <SettingsModal />
        <UpdateModal />
        <AlertDialog />
      </DragAndDropOverlay>
    </div>
  );
}

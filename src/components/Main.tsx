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
    <div className="main-body">
      <DragAndDropOverlay enabled={dragEnabled}>
        {settings && !settings.heroesPath && (
          <Alert variant="warning" className="mb-0">
            <Alert.Heading>Heroes of the Storm Not Found</Alert.Heading>
            <p>
              Please configure your Heroes of the Storm installation folder in Settings before
              installing custom maps.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                className="d-inline-flex align-items-center gap-1"
                onClick={openSettingsModal}
              >
                <IconSettings size={14} />
                <span>Open Settings</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="d-inline-flex align-items-center gap-1"
                onClick={() => void pickHeroesFolder()}
              >
                <IconFolderOpen size={14} />
                <span>Select Folder</span>
              </Button>
              <Button
                variant="outline-light"
                size="sm"
                className="d-inline-flex align-items-center gap-1"
                onClick={() => void redetectHeroesPath()}
              >
                <IconRefresh size={14} />
                <span>Auto-Detect</span>
              </Button>
            </div>
          </Alert>
        )}
        {settings?.heroesPath && (
          <div className="d-flex flex-column gap-4">
            {settings.installedMaps.length > 0 && (
              <section>
                <h2 className="h4 mb-3">Installed Maps</h2>
                <InstalledMaps />
              </section>
            )}
            {settings.showStormMapGenerator && (
              <section>
                <h2 className="h4 mb-3">Storm Map Generator</h2>
                <StormMapGenerator />
              </section>
            )}
            <section>
              <h2 className="h4 mb-3">Download / Install</h2>
              <MapTable />
            </section>
          </div>
        )}
        <SettingsModal />
        <UpdateModal />
        <AlertDialog />
      </DragAndDropOverlay>
    </div>
  );
}

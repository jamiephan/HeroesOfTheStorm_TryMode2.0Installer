import { useEffect, useState } from 'react';
import { Alert } from 'react-bootstrap';
import { hasOpenModal, useGlobalContext } from '../context/GlobalContext';
import DragAndDropOverlay from './DragAndDropOverlay';
import InstalledMaps from './InstalledMaps';
import MapTable from './MapTable';
import SettingsModal from './SettingsModal';
import StormMapGenerator from './StormMapGenerator';
import UpdateModal from './UpdateModal';
import AlertDialog from './shared/AlertDialog';
import Toasts from './shared/Toasts';
import IconButton from './shared/IconButton';
import { IconFolderOpen, IconRefresh, IconSettings } from './shared/Icons';

export default function Main() {
  const { state, openSettingsModal, pickHeroesFolder, redetectHeroesPath } = useGlobalContext();
  const settings = state.settings;
  const hasHeroesPath = Boolean(settings?.heroesPath);
  const [sectionsAnimated, setSectionsAnimated] = useState(false);

  useEffect(() => {
    if (!hasHeroesPath) {
      setSectionsAnimated(false);
      return;
    }
    const rafId = requestAnimationFrame(() => {
      setSectionsAnimated(true);
    });
    return () => cancelAnimationFrame(rafId);
  }, [hasHeroesPath]);

  const dragEnabled = Boolean(hasHeroesPath && !hasOpenModal(state));

  return (
    <div className="main-body">
      <DragAndDropOverlay enabled={dragEnabled}>
        {settings && !settings.heroesPath && (
          <Alert variant="warning" className="mb-0 text-dark">
            <Alert.Heading>Heroes of the Storm Not Found</Alert.Heading>
            <p>
              Please configure your Heroes of the Storm installation folder in Settings before
              installing custom maps.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <IconButton variant="primary" onClick={openSettingsModal} icon={<IconSettings />}>
                Open Settings
              </IconButton>
              <IconButton
                variant="dark"
                onClick={() => void pickHeroesFolder()}
                icon={<IconFolderOpen />}
              >
                Browse
              </IconButton>
              <IconButton
                variant="dark"
                disabled={state.isRedetectingHeroesPath}
                onClick={() => void redetectHeroesPath()}
                icon={<IconRefresh />}
              >
                Auto-Detect
              </IconButton>
            </div>
          </Alert>
        )}
        {settings?.heroesPath && (
          <div className="d-flex flex-column">
            <section
              className="collapsible-section"
              data-animated={sectionsAnimated ? 'true' : undefined}
              hidden={settings.installedMaps.length === 0}
            >
              <h2 className="h4 mb-3">Installed Maps</h2>
              <InstalledMaps />
            </section>
            <section
              className="collapsible-section"
              data-animated={sectionsAnimated ? 'true' : undefined}
              hidden={!settings.showStormMapGenerator}
            >
              <h2 className="h4 mb-3">Storm Map Generator</h2>
              <StormMapGenerator />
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

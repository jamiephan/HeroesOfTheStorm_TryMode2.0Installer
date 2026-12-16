import { Badge, Button, Modal } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import Config from './Config';
import {
  IconClose,
  IconFolderOpen,
  IconInfoCircle,
  IconRefresh,
  IconSettings,
} from './shared/Icons';
import OpenFolderButton from './shared/OpenFolderButton';

export default function SettingsModal() {
  const { state, closeSettingsModal, checkForUpdates } = useGlobalContext();

  const handleCheckForUpdates = () => {
    closeSettingsModal();
    void checkForUpdates();
  };

  return (
    <Modal show={state.settingsModalOpen} onHide={closeSettingsModal} size="lg" centered scrollable>
      <Modal.Header closeButton>
        <Modal.Title className="d-inline-flex align-items-center gap-2">
          <IconSettings size={20} />
          <span>Settings</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Config />

        <hr className="my-4" />

        <section aria-labelledby="settings-about-heading">
          <h6 id="settings-about-heading" className="d-inline-flex align-items-center gap-2 mb-2">
            <IconInfoCircle size={16} />
            <span>About</span>
          </h6>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <span>{state.settings?.appName ?? 'Try Mode 2.0 Installer'}</span>
            {state.appVersion && <Badge bg="secondary">v{state.appVersion}</Badge>}
          </div>
        </section>
      </Modal.Body>
      <Modal.Footer className="d-flex flex-wrap justify-content-between gap-2">
        <div className="d-flex flex-wrap gap-2">
          {state.settings?.heroesPath && (
            <OpenFolderButton
              variant="outline-primary"
              className="d-inline-flex align-items-center gap-1"
              path={state.settings.heroesPath}
            >
              <IconFolderOpen />
              <span>Open Heroes Folder</span>
            </OpenFolderButton>
          )}
          <Button
            variant="outline-info"
            className="d-inline-flex align-items-center gap-1"
            onClick={handleCheckForUpdates}
          >
            <IconRefresh />
            <span>Check for Updates</span>
          </Button>
        </div>

        <Button
          variant="outline-light"
          className="d-inline-flex align-items-center gap-1"
          onClick={closeSettingsModal}
        >
          <IconClose />
          <span>Close</span>
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

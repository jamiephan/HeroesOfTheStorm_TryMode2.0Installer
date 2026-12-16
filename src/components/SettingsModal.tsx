import { Badge, Button, Modal } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import Config from './Config';
import { IconClose, IconRefresh, IconSettings } from './shared/Icons';

export default function SettingsModal() {
  const { state, closeSettingsModal, checkForUpdates } = useGlobalContext();

  const handleCheckForUpdates = () => {
    closeSettingsModal();
    void checkForUpdates();
  };

  return (
    <Modal show={state.settingsModalOpen} onHide={closeSettingsModal} centered scrollable>
      <Modal.Header closeButton>
        <Modal.Title className="d-inline-flex align-items-center gap-2">
          <IconSettings size={20} />
          <span>Settings</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Config />

        <section className="settings-section" aria-labelledby="settings-about-heading">
          <h6 id="settings-about-heading" className="settings-section-title">
            About
          </h6>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <span className="fw-medium">
                {state.settings?.appName ?? 'Try Mode 2.0 Installer'}
              </span>
              {state.appVersion && <Badge bg="secondary">v{state.appVersion}</Badge>}
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="d-inline-flex align-items-center gap-1"
              onClick={handleCheckForUpdates}
            >
              <IconRefresh size={14} />
              <span>Check for Updates</span>
            </Button>
          </div>
        </section>
      </Modal.Body>
      <Modal.Footer>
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

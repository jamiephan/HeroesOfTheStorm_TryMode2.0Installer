import { Button, Modal } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import Config from './Config';
import ExternalLink from './shared/ExternalLink';
import { IconRefresh, IconSettings } from './shared/Icons';

const REPO_URL = 'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer';

export default function SettingsModal() {
  const { state, closeSettingsModal, checkForUpdates } = useGlobalContext();

  const handleCheckForUpdates = () => {
    closeSettingsModal();
    void checkForUpdates();
  };

  return (
    <Modal
      show={state.settingsModalOpen}
      onHide={closeSettingsModal}
      restoreFocus={false}
      centered
      scrollable
    >
      <Modal.Header closeButton>
        <Modal.Title className="d-inline-flex align-items-center gap-2">
          <IconSettings size={20} strokeWidth={2} />
          <span>Settings</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Config />
      </Modal.Body>
      <Modal.Footer className="d-flex align-items-center justify-content-between py-2">
        <div className="d-flex align-items-center gap-2 small text-body-secondary">
          {state.appVersion && (
            <>
              <ExternalLink href={`${REPO_URL}/releases/tag/v${state.appVersion}`}>
                v{state.appVersion}
              </ExternalLink>
              <span aria-hidden="true">·</span>
            </>
          )}
          <ExternalLink href={REPO_URL}>Source Code</ExternalLink>
        </div>
        <Button
          variant="outline-light"
          size="sm"
          className="d-inline-flex align-items-center gap-1"
          onClick={handleCheckForUpdates}
        >
          <IconRefresh size={16} />
          <span>Check for Updates</span>
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

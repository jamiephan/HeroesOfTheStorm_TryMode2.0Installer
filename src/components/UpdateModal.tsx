import { Button, Modal, ProgressBar, Spinner } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import {
  IconAlertCircle,
  IconCheckCircle,
  IconDownload,
  IconInfoCircle,
  IconLaunch,
  IconRefresh,
} from './shared/Icons';

export default function UpdateModal() {
  const { state, closeUpdateModal, checkForUpdates, installUpdate, openExternalUrl } =
    useGlobalContext();

  const {
    updateModalOpen,
    isCheckingUpdate,
    isInstallingUpdate,
    updateResult,
    updateError,
    updateProgress,
  } = state;

  const progressPercent =
    updateProgress?.total && updateProgress.total > 0
      ? Math.min(100, Math.round((updateProgress.downloaded / updateProgress.total) * 100))
      : undefined;

  const isStacked = state.settingsModalOpen;

  return (
    <Modal
      show={updateModalOpen}
      onHide={isInstallingUpdate ? undefined : closeUpdateModal}
      centered
      backdrop={isInstallingUpdate ? 'static' : true}
      keyboard={!isInstallingUpdate}
      className={isStacked ? 'modal-stacked' : undefined}
      backdropClassName={isStacked ? 'modal-backdrop-stacked' : undefined}
    >
      <Modal.Header closeButton={!isInstallingUpdate}>
        <Modal.Title className="d-inline-flex align-items-center gap-2">
          <IconRefresh size={20} strokeWidth={2} />
          <span>Check for Updates</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {isCheckingUpdate && (
          <div className="d-flex align-items-center gap-2">
            <Spinner animation="border" size="sm" role="status" />
            <span>Checking GitHub Releases for updates...</span>
          </div>
        )}

        {updateError && (
          <p className="text-danger d-flex align-items-start gap-2 mb-0">
            <IconAlertCircle className="flex-shrink-0 mt-1" />
            <span>{updateError}</span>
          </p>
        )}

        {!isCheckingUpdate && updateResult && (
          <>
            {updateResult.updateAvailable ? (
              <>
                <p className="d-flex align-items-start gap-2 mb-3">
                  <IconInfoCircle className="text-info flex-shrink-0 mt-1" />
                  <span>
                    A new version is available: <b>v{updateResult.latestVersion}</b> (current:{' '}
                    <code>v{updateResult.currentVersion}</code>).
                  </span>
                </p>
                {updateResult.releaseNotes && (
                  <div className="release-notes-box">{updateResult.releaseNotes}</div>
                )}
              </>
            ) : (
              <p className="text-success d-flex align-items-center gap-2 mb-0">
                <IconCheckCircle className="flex-shrink-0" />
                <span>
                  You are up to date! Current version: <code>v{updateResult.currentVersion}</code>.
                </span>
              </p>
            )}
          </>
        )}

        {isInstallingUpdate && (
          <div className="mt-3">
            <p className="mb-1">
              {updateProgress?.stage === 'installing'
                ? 'Installing update and restarting...'
                : 'Downloading update...'}
            </p>
            <ProgressBar
              animated
              now={progressPercent ?? 100}
              label={progressPercent !== undefined ? `${progressPercent}%` : undefined}
            />
          </div>
        )}
      </Modal.Body>
      {!isCheckingUpdate && (!isInstallingUpdate || Boolean(updateResult?.updateAvailable)) && (
        <Modal.Footer>
          {!isInstallingUpdate && (
            <Button
              variant="secondary"
              size="sm"
              className="d-inline-flex align-items-center gap-1"
              onClick={() => void checkForUpdates()}
            >
              <IconRefresh size={16} />
              <span>Check Again</span>
            </Button>
          )}

          {updateResult?.updateAvailable &&
            (updateResult.canAutoInstall ? (
              <Button
                variant="primary"
                size="sm"
                className="d-inline-flex align-items-center gap-1"
                disabled={isInstallingUpdate}
                onClick={() => void installUpdate()}
              >
                <IconDownload size={16} />
                <span>Download &amp; Install</span>
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                className="d-inline-flex align-items-center gap-1"
                onClick={() => void openExternalUrl(updateResult.releaseUrl)}
              >
                <IconLaunch size={16} />
                <span>Open GitHub Release</span>
              </Button>
            ))}
        </Modal.Footer>
      )}
    </Modal>
  );
}

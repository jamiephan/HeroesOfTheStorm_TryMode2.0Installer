import { Modal, ProgressBar, Spinner } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import AppModal from './shared/AppModal';
import IconButton from './shared/IconButton';
import {
  IconAlertCircle,
  IconCheckCircle,
  IconDownload,
  IconInfoCircle,
  IconLaunch,
  IconRefresh,
} from './shared/Icons';
import ReleaseNotes from './shared/ReleaseNotes';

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

  return (
    <AppModal
      show={updateModalOpen}
      onHide={closeUpdateModal}
      busy={isInstallingUpdate}
      stacked={state.settingsModalOpen}
      icon={<IconRefresh size={20} strokeWidth={2} />}
      title={updateResult?.updateAvailable ? 'Update Available' : 'Check for Updates'}
    >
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
                    A new version is available: <b>v{updateResult.latestVersion}</b> (current: v
                    {updateResult.currentVersion}).
                  </span>
                </p>
                {updateResult.releaseNotes && (
                  <ReleaseNotes>{updateResult.releaseNotes}</ReleaseNotes>
                )}
              </>
            ) : (
              <p className="text-success d-flex align-items-center gap-2 mb-0">
                <IconCheckCircle className="flex-shrink-0" />
                <span>You are up to date! Current version: v{updateResult.currentVersion}.</span>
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
      {(updateResult?.updateAvailable || updateError) && (
        <Modal.Footer className="align-items-stretch">
          {!updateResult?.updateAvailable && (
            <IconButton
              variant="primary"
              onClick={() => void checkForUpdates()}
              icon={<IconRefresh />}
            >
              Try Again
            </IconButton>
          )}

          {updateResult?.updateAvailable &&
            (updateResult.canAutoInstall ? (
              <IconButton
                variant="primary"
                disabled={isInstallingUpdate}
                onClick={() => void installUpdate()}
                icon={<IconDownload />}
              >
                Download &amp; Install
              </IconButton>
            ) : (
              <IconButton
                variant="primary"
                onClick={() => void openExternalUrl(updateResult.releaseUrl)}
                icon={<IconLaunch />}
              >
                Open GitHub Release
              </IconButton>
            ))}
        </Modal.Footer>
      )}
    </AppModal>
  );
}

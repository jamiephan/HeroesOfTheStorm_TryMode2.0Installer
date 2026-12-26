import { Modal, ProgressBar } from 'react-bootstrap';
import { Trans, useTranslation } from 'react-i18next';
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
import LoadingMessage from './shared/LoadingMessage';
import ReleaseNotes from './shared/ReleaseNotes';

export default function UpdateModal() {
  const { t } = useTranslation();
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
      title={updateResult?.updateAvailable ? t('update.available') : t('update.check')}
    >
      <Modal.Body>
        {isCheckingUpdate && <LoadingMessage>{t('update.checking')}</LoadingMessage>}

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
                    <Trans
                      i18nKey="update.newVersion"
                      values={{
                        latest: updateResult.latestVersion,
                        current: updateResult.currentVersion,
                      }}
                      components={{ b: <b /> }}
                    />
                  </span>
                </p>
                {updateResult.releaseNotes && (
                  <ReleaseNotes>{updateResult.releaseNotes}</ReleaseNotes>
                )}
              </>
            ) : (
              <p className="text-success d-flex align-items-center gap-2 mb-0">
                <IconCheckCircle className="flex-shrink-0" />
                <span>{t('update.upToDate', { current: updateResult.currentVersion })}</span>
              </p>
            )}
          </>
        )}

        {isInstallingUpdate && (
          <div className="mt-3">
            <p className="mb-1">
              {updateProgress?.stage === 'installing'
                ? t('update.installing')
                : t('update.downloading')}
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
              {t('update.tryAgain')}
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
                {t('update.downloadInstall')}
              </IconButton>
            ) : (
              <IconButton
                variant="primary"
                onClick={() => void openExternalUrl(updateResult.releaseUrl)}
                icon={<IconLaunch />}
              >
                {t('update.openRelease')}
              </IconButton>
            ))}
        </Modal.Footer>
      )}
    </AppModal>
  );
}

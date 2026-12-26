import { Modal } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { useGlobalContext } from '../context/GlobalContext';
import Config from './Config';
import AppModal from './shared/AppModal';
import ExternalLink from './shared/ExternalLink';
import IconButton from './shared/IconButton';
import { IconRefresh, IconSettings } from './shared/Icons';

const REPO_URL = 'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer';

export default function SettingsModal() {
  const { t } = useTranslation();
  const { state, closeSettingsModal, checkForUpdates } = useGlobalContext();

  return (
    <AppModal
      show={state.settingsModalOpen}
      onHide={closeSettingsModal}
      restoreFocus={false}
      scrollable
      icon={<IconSettings size={20} strokeWidth={2} />}
      title={t('settings.title')}
    >
      <Modal.Body>
        <Config />
      </Modal.Body>
      <Modal.Footer className="justify-content-between">
        <div className="d-flex align-items-center gap-2 small text-body-secondary">
          {state.appVersion && (
            <>
              <ExternalLink href={`${REPO_URL}/releases/tag/v${state.appVersion}`}>
                v{state.appVersion}
              </ExternalLink>
              <span aria-hidden="true">·</span>
            </>
          )}
          <ExternalLink href={REPO_URL}>{t('settings.sourceCode')}</ExternalLink>
        </div>
        <IconButton variant="primary" onClick={() => void checkForUpdates()} icon={<IconRefresh />}>
          {t('update.check')}
        </IconButton>
      </Modal.Footer>
    </AppModal>
  );
}

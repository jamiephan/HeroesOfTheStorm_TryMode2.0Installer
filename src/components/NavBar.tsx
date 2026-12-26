import { ButtonGroup, Container, Navbar } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import appIcon from '../assets/icon.png';
import { hasOpenModal, useGlobalContext } from '../context/GlobalContext';
import IconButton from './shared/IconButton';
import IconOnlyButton from './shared/IconOnlyButton';
import { IconClose, IconMinimize, IconSettings } from './shared/Icons';

export default function NavBar() {
  const { t } = useTranslation();
  const { state, openSettingsModal, minimizeWindow, closeApp } = useGlobalContext();

  return (
    <Navbar bg="dark" variant="dark" fixed="top" className="app-navbar" data-tauri-drag-region>
      <Container data-tauri-drag-region>
        <Navbar.Brand data-tauri-drag-region className="d-flex align-items-center">
          <img
            src={appIcon}
            alt=""
            width={30}
            height={30}
            className="me-2"
            draggable={false}
            data-tauri-drag-region
          />
          <span data-tauri-drag-region>{state.settings?.appName ?? 'Try Mode 2.0 Installer'}</span>
        </Navbar.Brand>

        <div className="d-flex gap-4 ms-auto">
          <IconButton
            variant="primary"
            disabled={hasOpenModal(state)}
            icon={<IconSettings />}
            onClick={(e) => {
              e.currentTarget.blur();
              openSettingsModal();
            }}
          >
            {t('settings.title')}
          </IconButton>

          <ButtonGroup aria-label={t('nav.windowControls')}>
            <IconOnlyButton
              variant="dark"
              label={t('nav.minimize')}
              className="p-2"
              onClick={() => void minimizeWindow()}
              icon={<IconMinimize size={20} strokeWidth={2} />}
            />
            <IconOnlyButton
              variant="danger"
              label={t('common.close')}
              className="p-2"
              onClick={() => void closeApp()}
              icon={<IconClose size={20} strokeWidth={2} />}
            />
          </ButtonGroup>
        </div>
      </Container>
    </Navbar>
  );
}

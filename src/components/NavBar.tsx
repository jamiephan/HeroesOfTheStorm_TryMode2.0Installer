import { Button, ButtonGroup, Container, Navbar } from 'react-bootstrap';
import appIcon from '../assets/icon.png';
import { hasOpenModal, useGlobalContext } from '../context/GlobalContext';
import CloseAppButton from './shared/CloseAppButton';
import IconButton from './shared/IconButton';
import { IconMinimize, IconSettings } from './shared/Icons';

export default function NavBar() {
  const { state, openSettingsModal, minimizeWindow } = useGlobalContext();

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
            Settings
          </IconButton>

          <ButtonGroup aria-label="Window controls">
            <Button
              variant="dark"
              aria-label="Minimize"
              title="Minimize"
              className="d-inline-flex align-items-center p-2"
              onClick={() => void minimizeWindow()}
            >
              <IconMinimize size={20} strokeWidth={2} />
            </Button>
            <CloseAppButton />
          </ButtonGroup>
        </div>
      </Container>
    </Navbar>
  );
}

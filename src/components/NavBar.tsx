import { Button, Container, Navbar } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import CloseAppButton from './shared/CloseAppButton';
import { IconSettings } from './shared/Icons';

export default function NavBar() {
  const { state, openSettingsModal } = useGlobalContext();

  return (
    <Navbar bg="dark" variant="dark" fixed="top" className="app-navbar" data-tauri-drag-region>
      <Container data-tauri-drag-region>
        <Navbar.Brand data-tauri-drag-region className="d-flex align-items-center">
          <div className="d-inline-block align-top logo-image" />
          <span data-tauri-drag-region>{state.settings?.appName ?? 'Try Mode 2.0 Installer'}</span>
        </Navbar.Brand>

        <div className="d-flex align-items-center gap-2 ms-auto">
          <Button
            variant="outline-light"
            aria-label="Settings"
            title="Settings"
            className="d-inline-flex align-items-center justify-content-center btn-navbar-icon"
            onClick={(e) => {
              e.currentTarget.blur();
              openSettingsModal();
            }}
          >
            <IconSettings size={20} strokeWidth={2} />
          </Button>

          <CloseAppButton className="btn-navbar-icon" />
        </div>
      </Container>
    </Navbar>
  );
}

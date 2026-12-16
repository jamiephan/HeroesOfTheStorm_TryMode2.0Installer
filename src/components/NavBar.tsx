import { Button, Container, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import CloseAppButton from './shared/CloseAppButton';
import { IconSettings } from './shared/Icons';

export default function NavBar() {
  const { state, openExternalUrl, openSettingsModal } = useGlobalContext();

  return (
    <Navbar bg="dark" variant="dark" fixed="top" className="app-navbar" data-tauri-drag-region>
      <Container data-tauri-drag-region>
        <Navbar.Brand data-tauri-drag-region className="d-flex align-items-center">
          <div className="d-inline-block align-top logo-image" />
          <span data-tauri-drag-region>{state.settings?.appName ?? 'Try Mode 2.0 Installer'}</span>
        </Navbar.Brand>
        <Navbar.Collapse id="navbarScroll" data-tauri-drag-region>
          <Nav className="me-auto">
            <NavDropdown title="Links" id="navbarScrollingDropdown">
              <NavDropdown.Item
                onClick={() =>
                  void openExternalUrl(
                    'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer',
                  )
                }
              >
                Source Code
              </NavDropdown.Item>
              <NavDropdown.Item
                onClick={() =>
                  void openExternalUrl(
                    'https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest',
                  )
                }
              >
                Get latest version
              </NavDropdown.Item>
              <NavDropdown.Divider />
              <NavDropdown.Item
                onClick={() => void openExternalUrl('https://github.com/jamiephan')}
              >
                My GitHub
              </NavDropdown.Item>
              <NavDropdown.Item onClick={() => void openExternalUrl('https://jamiephan.net')}>
                My Website
              </NavDropdown.Item>
            </NavDropdown>
          </Nav>

          <div className="d-flex align-items-center gap-2">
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
              <IconSettings size={20} />
            </Button>

            <CloseAppButton className="btn-navbar-icon" />
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

import { Button, Container, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import CloseAppButton from './shared/CloseAppButton';
import { IconSettings } from './shared/Icons';

export default function NavBar() {
  const { state, openExternalUrl, openSettingsModal } = useGlobalContext();

  return (
    <Navbar bg="dark" variant="dark" className="navbar" data-tauri-drag-region>
      <Container data-tauri-drag-region>
        <Navbar.Brand data-tauri-drag-region className="d-flex align-items-center">
          <div className="d-inline-block align-top logo-image" />
          <span data-tauri-drag-region>{state.settings?.appName ?? 'Try Mode 2.0 Installer'}</span>
        </Navbar.Brand>
        <Navbar.Collapse id="navbarScroll" data-tauri-drag-region>
          <Nav className="me-auto my-2 my-lg-0" style={{ maxHeight: '100px' }} navbarScroll>
            <NavDropdown title="Links" id="navbarScrollingDropdown" menuVariant="dark">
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

          <Button
            variant="outline-light"
            className="me-2 d-inline-flex align-items-center gap-1"
            onClick={openSettingsModal}
          >
            <IconSettings />
            <span>Settings</span>
          </Button>

          <CloseAppButton />
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

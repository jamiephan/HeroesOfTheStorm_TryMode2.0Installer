import { Alert, Badge } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import ExternalLink from './shared/ExternalLink';

export default function MapTableHelp() {
  const { state, updateSettings } = useGlobalContext();

  return (
    <Alert
      variant="dark"
      className="mb-3"
      closeVariant="white"
      dismissible
      onClose={() =>
        void updateSettings({
          showMapInstallDescription: false,
        })
      }
    >
      <p>
        This section allows you to install maps from{' '}
        <ExternalLink href="https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0">
          Try Mode 2.0
        </ExternalLink>{' '}
        (
        <ExternalLink href="https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/latest">
          GitHub Release
        </ExternalLink>
        ) directly without manually downloading and installing them yourself. You can also drag and
        drop any <code>.stormmap</code> / <code>.sc2map</code> file onto this window.
      </p>
      <p>
        Select the map you would like to download and install (Maps marked with{' '}
        <Badge bg="light" text="dark">
          AI
        </Badge>{' '}
        will populate with AI players).
      </p>
      <ul>
        {state.mapSlots.map((slot) => (
          <li key={slot.id}>
            <code>{slot.name}</code>: {slot.description.text}
            {slot.description.inGamePath && (
              <ul>
                <li>
                  The map can be launched in game via:{' '}
                  <code>{slot.description.inGamePath.join(' -> ')}</code>
                </li>
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="mb-0">
        You can also click &quot;Run&quot; to run a map directly without replacing your installed
        maps. However, there may be some issues such as talents not loading.
      </p>
    </Alert>
  );
}

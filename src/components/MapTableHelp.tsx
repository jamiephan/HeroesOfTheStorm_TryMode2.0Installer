import { Alert } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';

export default function MapTableHelp() {
  const { updateSettings } = useGlobalContext();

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
      You can also install a <code>.stormmap</code> or <code>.sc2map</code> file by dropping it onto
      this window.
    </Alert>
  );
}

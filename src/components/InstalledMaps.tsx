import { Button, ButtonGroup, Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import { IconFolderOpen, IconPlay, IconTrash } from './shared/Icons';

export default function InstalledMaps() {
  const { state, showDialog, deleteInstalledMap, locateInstalledMap, launchInstalledMap } =
    useGlobalContext();

  const settings = state.settings;
  if (!settings) return null;

  const installedSlots = state.mapSlots.filter((slot) => settings.installedMaps.includes(slot.id));

  return (
    <Table style={{ maxWidth: '60%' }}>
      <thead>
        <tr>
          <th>Name</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {installedSlots.map((slot) => (
          <tr key={slot.id}>
            <td>{slot.name}</td>
            <td>
              <ButtonGroup>
                {settings.platform === 'windows' && (
                  <Button
                    variant="secondary"
                    className="d-inline-flex align-items-center gap-1"
                    onClick={() => void launchInstalledMap(slot.id)}
                  >
                    <IconPlay />
                    <span>Run</span>
                  </Button>
                )}
                <Button
                  className="d-inline-flex align-items-center gap-1"
                  onClick={() => void locateInstalledMap(slot.id)}
                >
                  <IconFolderOpen />
                  <span>Locate</span>
                </Button>
                <Button
                  variant="danger"
                  className="d-inline-flex align-items-center gap-1"
                  onClick={() => {
                    if (settings.showConfirmDeletedMap) {
                      showDialog(
                        `Confirm delete custom ${slot.name}?`,
                        `Are you sure you want to delete the custom installed ${slot.name}? This will revert to the default in-game map.`,
                        {
                          withYesNo: true,
                          callback: () => {
                            void deleteInstalledMap(slot.id);
                          },
                        },
                      );
                    } else {
                      void deleteInstalledMap(slot.id);
                    }
                  }}
                >
                  <IconTrash />
                  <span>Delete</span>
                </Button>
              </ButtonGroup>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

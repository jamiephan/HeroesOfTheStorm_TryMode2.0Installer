import { Button, Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import { IconFolderOpen, IconPlay, IconTrash } from './shared/Icons';

export default function InstalledMaps() {
  const { state, showDialog, deleteInstalledMap, locateInstalledMap, launchInstalledMap } =
    useGlobalContext();

  const settings = state.settings;
  if (!settings) return null;

  const installedSlots = state.mapSlots.filter((slot) => settings.installedMaps.includes(slot.id));

  return (
    <Table bordered hover responsive className="align-middle mb-0">
      <thead>
        <tr>
          <th>Name</th>
          <th className="text-end">Actions</th>
        </tr>
      </thead>
      <tbody>
        {installedSlots.map((slot) => (
          <tr key={slot.id}>
            <td>{slot.name}</td>
            <td className="text-end text-nowrap">
              <div className="d-inline-flex flex-wrap justify-content-end gap-2">
                {settings.platform === 'windows' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="d-inline-flex align-items-center gap-1"
                    onClick={() => void launchInstalledMap(slot.id)}
                  >
                    <IconPlay size={14} />
                    <span>Run</span>
                  </Button>
                )}
                <Button
                  variant="outline-light"
                  size="sm"
                  className="d-inline-flex align-items-center gap-1"
                  onClick={() => void locateInstalledMap(slot.id)}
                >
                  <IconFolderOpen size={14} />
                  <span>Locate</span>
                </Button>
                <Button
                  variant="danger"
                  size="sm"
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
                  <IconTrash size={14} />
                  <span>Delete</span>
                </Button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

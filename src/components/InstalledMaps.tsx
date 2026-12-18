import { useState } from 'react';
import { Button, Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot } from '../types';
import { IconFolderOpen, IconPlay, IconTrash } from './shared/Icons';

export default function InstalledMaps() {
  const {
    state,
    confirmIfSlotInstalled,
    deleteInstalledMap,
    locateInstalledMap,
    launchInstalledMap,
  } = useGlobalContext();

  const settings = state.settings;
  const installedSlots = settings
    ? state.mapSlots.filter((slot) => settings.installedMaps.includes(slot.id))
    : [];

  const [cachedSlots, setCachedSlots] = useState<MapSlot[]>(installedSlots);
  if (
    installedSlots.length > 0 &&
    (installedSlots.length !== cachedSlots.length ||
      installedSlots.some((slot, idx) => cachedSlots[idx]?.id !== slot.id))
  ) {
    setCachedSlots(installedSlots);
  }

  if (!settings) return null;

  const renderedSlots = installedSlots.length > 0 ? installedSlots : cachedSlots;
  if (renderedSlots.length === 0) return null;

  return (
    <Table bordered hover responsive className="align-middle mb-0">
      <thead>
        <tr>
          <th>Name</th>
          <th className="text-end">Actions</th>
        </tr>
      </thead>
      <tbody>
        {renderedSlots.map((slot) => (
          <tr key={slot.id}>
            <td>{slot.name}</td>
            <td className="text-end text-nowrap">
              <div className="d-inline-flex flex-wrap justify-content-end gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="d-inline-flex align-items-center gap-1"
                  onClick={() => void launchInstalledMap(slot.id)}
                >
                  <IconPlay size={16} />
                  <span>Run</span>
                </Button>
                <Button
                  variant="outline-light"
                  size="sm"
                  className="d-inline-flex align-items-center gap-1"
                  onClick={() => void locateInstalledMap(slot.id)}
                >
                  <IconFolderOpen size={16} />
                  <span>Locate</span>
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  className="d-inline-flex align-items-center gap-1"
                  onClick={() => {
                    confirmIfSlotInstalled(
                      slot.id,
                      `Confirm delete custom ${slot.name}?`,
                      `Are you sure you want to delete the custom installed ${slot.name}? This will revert to the default in-game map.`,
                      () => {
                        void deleteInstalledMap(slot.id);
                      },
                    );
                  }}
                >
                  <IconTrash size={16} />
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

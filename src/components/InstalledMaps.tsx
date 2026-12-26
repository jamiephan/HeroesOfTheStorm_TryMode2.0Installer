import { useState } from 'react';
import { ButtonGroup, Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import type { MapSlot } from '../types';
import IconButton from './shared/IconButton';
import { IconLaunch, IconPlay, IconTrash } from './shared/Icons';

export default function InstalledMaps() {
  const { state, slots, deleteInstalledMap, locateInstalledMap, launchInstalledMap } =
    useGlobalContext();

  const settings = state.settings;
  const installedSlots = slots.filter((slot) => slot.installed);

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
    <Table hover responsive className="align-middle mb-0">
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
              <ButtonGroup size="sm" aria-label={`${slot.name} actions`}>
                <IconButton
                  variant="secondary"
                  onClick={() => void launchInstalledMap(slot.id)}
                  icon={<IconPlay />}
                >
                  Run
                </IconButton>
                <IconButton
                  variant="primary"
                  onClick={() => void locateInstalledMap(slot.id)}
                  icon={<IconLaunch />}
                >
                  Locate
                </IconButton>
                <IconButton
                  variant="danger"
                  onClick={() => deleteInstalledMap(slot)}
                  icon={<IconTrash />}
                >
                  Delete
                </IconButton>
              </ButtonGroup>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

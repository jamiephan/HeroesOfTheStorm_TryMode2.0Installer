import { Table } from 'react-bootstrap';
import { useGlobalContext } from '../context/GlobalContext';
import MapSlotRow from './MapSlotRow';

export default function SinglePlayerMaps() {
  const { slots } = useGlobalContext();

  return (
    <>
      <h2 className="h4 mb-3">Single Player Maps</h2>
      <Table hover className="align-middle mb-0">
        <thead>
          <tr>
            <th>Map</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {slots.map((slot) => (
            <MapSlotRow key={slot.id} slot={slot} />
          ))}
        </tbody>
      </Table>
    </>
  );
}

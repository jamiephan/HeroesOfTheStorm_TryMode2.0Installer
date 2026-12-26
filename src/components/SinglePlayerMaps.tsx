import { Table } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { useGlobalContext } from '../context/GlobalContext';
import MapSlotRow from './MapSlotRow';

export default function SinglePlayerMaps() {
  const { t } = useTranslation();
  const { slots } = useGlobalContext();

  return (
    <>
      <h2 className="h4 mb-3">{t('slots.title')}</h2>
      <Table hover className="align-middle mb-0">
        <thead>
          <tr>
            <th>{t('common.map')}</th>
            <th className="text-end">{t('common.actions')}</th>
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

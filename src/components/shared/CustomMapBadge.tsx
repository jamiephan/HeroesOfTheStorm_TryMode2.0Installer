import { Badge } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';

/** Marks a map slot that has a custom map installed. */
export default function CustomMapBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Badge bg="light" text="dark" className={className}>
      {t('common.customMap')}
    </Badge>
  );
}

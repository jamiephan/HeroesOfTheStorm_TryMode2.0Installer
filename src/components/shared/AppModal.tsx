import type { ReactNode } from 'react';
import { Modal, type ModalProps } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';

interface AppModalProps extends Omit<ModalProps, 'title'> {
  icon: ReactNode;
  title: ReactNode;
  /** Shown above another open modal. */
  stacked?: boolean;
  /** Work is in progress, so the modal cannot be dismissed. */
  busy?: boolean;
}

/** Shared modal frame. Pass `Modal.Body` and `Modal.Footer` as children. */
export default function AppModal({
  icon,
  title,
  stacked = false,
  busy = false,
  onHide,
  children,
  ...rest
}: AppModalProps) {
  const { t } = useTranslation();
  return (
    <Modal
      centered
      contentClassName="bg-body border border-1 border-primary"
      {...rest}
      onHide={busy ? undefined : onHide}
      backdrop={busy ? 'static' : true}
      keyboard={!busy}
      className={stacked ? 'modal-stacked' : undefined}
      backdropClassName={stacked ? 'modal-backdrop-stacked' : undefined}
    >
      <Modal.Header closeButton={!busy} closeVariant="white" closeLabel={t('common.close')}>
        <Modal.Title className="d-inline-flex align-items-center gap-2">
          {icon}
          <span>{title}</span>
        </Modal.Title>
      </Modal.Header>
      {children}
    </Modal>
  );
}

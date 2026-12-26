import { Toast, ToastContainer } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { useGlobalContext } from '../../context/GlobalContext';
import { IconCheckCircle } from './Icons';

/** Long enough to read the "launch it in the game" hint in install messages. */
const TOAST_DELAY_MS = 8000;

/** Success messages. Errors and confirmations use `AlertDialog`. */
export default function Toasts() {
  const { t } = useTranslation();
  const { state, dismissToast } = useGlobalContext();

  return (
    <ToastContainer position="bottom-end" containerPosition="fixed" className="p-3">
      {state.toasts.map((toast) => (
        <Toast
          key={toast.id}
          autohide
          delay={TOAST_DELAY_MS}
          onClose={() => dismissToast(toast.id)}
        >
          <Toast.Header closeVariant="white" closeLabel={t('toast.dismiss')}>
            <IconCheckCircle className="text-success me-2" />
            <strong className="me-auto">{toast.title}</strong>
          </Toast.Header>
          <Toast.Body className="text-pre-wrap text-break">{toast.message}</Toast.Body>
        </Toast>
      ))}
    </ToastContainer>
  );
}

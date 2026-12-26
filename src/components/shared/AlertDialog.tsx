import { useRef } from 'react';
import { Button, Modal, Spinner } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import AppModal from './AppModal';
import { IconAlertCircle, IconInfoCircle, IconRefresh } from './Icons';

export default function AlertDialog() {
  const { state, closeDialog } = useGlobalContext();

  const handleConfirm = () => closeDialog(true);
  const handleCancel = () => closeDialog(false);

  const hasParentModal = state.settingsModalOpen || state.updateModalOpen;
  const isDialogStacked = hasParentModal || state.installingMap !== null;
  // Keep the last map so its name does not vanish while the modal fades out.
  const installingMapRef = useRef(state.installingMap);
  if (state.installingMap) installingMapRef.current = state.installingMap;
  const installingMap = installingMapRef.current;
  const isDialogLoading = Boolean(state.dialog.isLoading);

  return (
    <>
      <AppModal
        show={state.dialog.show}
        onHide={handleCancel}
        busy={isDialogLoading}
        stacked={isDialogStacked}
        icon={
          isDialogLoading ? (
            <IconRefresh size={20} strokeWidth={2} />
          ) : state.dialog.confirmLabel ? (
            <IconAlertCircle size={20} strokeWidth={2} />
          ) : (
            <IconInfoCircle size={20} strokeWidth={2} />
          )
        }
        title={state.dialog.title}
      >
        <Modal.Body className="text-pre-wrap text-break">
          {isDialogLoading ? (
            <div className="d-flex align-items-center gap-2">
              <Spinner animation="border" size="sm" role="status" />
              <span>{state.dialog.message}</span>
            </div>
          ) : (
            state.dialog.message
          )}
        </Modal.Body>
        {!isDialogLoading && state.dialog.confirmLabel && (
          <Modal.Footer className="align-items-stretch">
            <Button variant="dark" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirm}>
              {state.dialog.confirmLabel}
            </Button>
          </Modal.Footer>
        )}
      </AppModal>

      <AppModal
        show={state.installingMap !== null}
        busy
        stacked={hasParentModal}
        icon={<Spinner animation="border" size="sm" role="status" />}
        title="Installing Map..."
      >
        <Modal.Body>
          <p className="mb-2">
            Downloading and installing <b>{installingMap?.prettyName}</b> to{' '}
            <b>{installingMap?.slotName}</b>.
          </p>
          <p className="text-body-secondary small mb-0">Please wait...</p>
        </Modal.Body>
      </AppModal>
    </>
  );
}

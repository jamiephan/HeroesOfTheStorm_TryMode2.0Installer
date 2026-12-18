import { Button, Modal, Spinner } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import { IconClose, IconInfoCircle, IconRefresh } from './Icons';

export default function AlertDialog() {
  const { state, closeDialog } = useGlobalContext();

  const handleConfirm = () => closeDialog(true);
  const handleCancel = () => closeDialog(false);
  const handleDismiss = () => closeDialog(!state.dialog.withYesNo);

  const hasParentModal = state.settingsModalOpen || state.updateModalOpen;
  const isDialogStacked = hasParentModal || state.installingMap !== null;
  const isDialogLoading = Boolean(state.dialog.isLoading);

  return (
    <>
      <Modal
        show={state.dialog.show}
        onHide={isDialogLoading ? undefined : handleDismiss}
        centered
        backdrop={isDialogLoading ? 'static' : true}
        keyboard={!isDialogLoading}
        className={isDialogStacked ? 'modal-stacked' : undefined}
        backdropClassName={isDialogStacked ? 'modal-backdrop-stacked' : undefined}
      >
        <Modal.Header closeButton={!isDialogLoading}>
          <Modal.Title className="d-inline-flex align-items-center gap-2">
            {isDialogLoading ? (
              <IconRefresh size={20} strokeWidth={2} />
            ) : (
              <IconInfoCircle size={20} strokeWidth={2} />
            )}
            <span>{state.dialog.title}</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="dialog-message">
          {isDialogLoading ? (
            <div className="d-flex align-items-center gap-2">
              <Spinner animation="border" size="sm" role="status" />
              <span>{state.dialog.message}</span>
            </div>
          ) : (
            state.dialog.message
          )}
        </Modal.Body>
        {!isDialogLoading && state.dialog.withYesNo && (
          <Modal.Footer>
            <Button
              variant="outline-light"
              size="sm"
              className="d-inline-flex align-items-center gap-1"
              onClick={handleCancel}
            >
              <IconClose size={16} />
              <span>Cancel</span>
            </Button>
            <Button variant="primary" size="sm" onClick={handleConfirm}>
              OK
            </Button>
          </Modal.Footer>
        )}
      </Modal>

      <Modal
        show={state.installingMap !== null}
        centered
        backdrop="static"
        keyboard={false}
        className={hasParentModal ? 'modal-stacked' : undefined}
        backdropClassName={hasParentModal ? 'modal-backdrop-stacked' : undefined}
      >
        <Modal.Header>
          <Modal.Title className="d-inline-flex align-items-center gap-2">
            <Spinner animation="border" size="sm" role="status" />
            <span>Installing Map...</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2">
            Downloading and installing <b>{state.installingMap?.prettyName}</b> to{' '}
            <b>{state.installingMap?.slotName}</b>.
          </p>
          <p className="text-body-secondary small mb-0">Please wait...</p>
        </Modal.Body>
      </Modal>
    </>
  );
}

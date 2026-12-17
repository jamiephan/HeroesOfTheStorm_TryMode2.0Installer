import { Button, Modal, Spinner } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import { IconClose, IconInfoCircle } from './Icons';

export default function AlertDialog() {
  const { state, closeDialog } = useGlobalContext();

  const handleConfirm = () => closeDialog(true);
  const handleCancel = () => closeDialog(false);

  return (
    <>
      <Modal show={state.dialog.show} onHide={handleCancel} centered>
        <Modal.Header closeButton>
          <Modal.Title className="d-inline-flex align-items-center gap-2">
            <IconInfoCircle size={20} strokeWidth={2} />
            <span>{state.dialog.title}</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="dialog-message">{state.dialog.message}</Modal.Body>
        <Modal.Footer>
          {state.dialog.withYesNo ? (
            <>
              <Button
                variant="outline-light"
                className="d-inline-flex align-items-center gap-1"
                onClick={handleCancel}
              >
                <IconClose />
                <span>Cancel</span>
              </Button>
              <Button variant="primary" onClick={handleConfirm}>
                OK
              </Button>
            </>
          ) : (
            <Button
              variant="outline-light"
              className="d-inline-flex align-items-center gap-1"
              onClick={handleConfirm}
            >
              <IconClose />
              <span>Close</span>
            </Button>
          )}
        </Modal.Footer>
      </Modal>

      <Modal show={state.installingMap !== null} centered backdrop="static" keyboard={false}>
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

import { Button, Modal } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';

export default function AlertDialog() {
  const { state, closeDialog } = useGlobalContext();

  const handleConfirm = () => closeDialog(true);
  const handleCancel = () => closeDialog(false);

  return (
    <>
      <Modal show={state.dialog.show} onHide={handleCancel} centered>
        <Modal.Header closeButton>
          <Modal.Title>{state.dialog.title}</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ overflowWrap: 'break-word', whiteSpace: 'pre-line' }}>
          {state.dialog.message}
        </Modal.Body>
        <Modal.Footer>
          {state.dialog.withYesNo ? (
            <>
              <Button variant="primary" onClick={handleConfirm}>
                OK
              </Button>
              <Button variant="secondary" onClick={handleCancel}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={handleConfirm}>
              Close
            </Button>
          )}
        </Modal.Footer>
      </Modal>

      <Modal show={state.installingMap !== null} centered backdrop="static" keyboard={false}>
        <Modal.Header>
          <Modal.Title>Installing Map...</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>
            Downloading and Installing <b>{state.installingMap?.prettyName}</b> at{' '}
            <b>{state.installingMap?.slotName}</b>.
          </p>
          <p>Please wait...</p>
        </Modal.Body>
      </Modal>
    </>
  );
}

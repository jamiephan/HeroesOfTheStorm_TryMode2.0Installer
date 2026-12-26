import { Button } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import { IconClose } from './Icons';

export default function CloseAppButton() {
  const { closeApp } = useGlobalContext();

  return (
    <Button
      variant="danger"
      aria-label="Close"
      title="Close"
      className="d-inline-flex align-items-center p-2"
      onClick={() => void closeApp()}
    >
      <IconClose size={20} strokeWidth={2} />
    </Button>
  );
}

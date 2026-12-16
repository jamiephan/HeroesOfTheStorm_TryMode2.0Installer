import { Button, type ButtonProps } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import { IconClose } from './Icons';

export default function CloseAppButton({ children, className, onClick, ...rest }: ButtonProps) {
  const { closeApp } = useGlobalContext();

  return (
    <Button
      variant="danger"
      aria-label={children ? undefined : 'Close'}
      title={children ? undefined : 'Close'}
      className={`d-inline-flex align-items-center justify-content-center gap-1 ${className ?? ''}`.trim()}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        void closeApp();
      }}
    >
      <IconClose />
      {children}
    </Button>
  );
}

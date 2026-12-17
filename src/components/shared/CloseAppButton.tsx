import { Button, type ButtonProps } from 'react-bootstrap';
import { useGlobalContext } from '../../context/GlobalContext';
import { IconClose } from './Icons';

export default function CloseAppButton({
  children,
  className,
  onClick,
  size,
  ...rest
}: ButtonProps) {
  const { closeApp } = useGlobalContext();
  const iconOnlyClass = children ? '' : 'btn-icon-only';

  return (
    <Button
      variant="danger"
      size={size}
      aria-label={children ? undefined : 'Close'}
      title={children ? undefined : 'Close'}
      className={`d-inline-flex align-items-center justify-content-center gap-1 ${iconOnlyClass} ${className ?? ''}`.trim()}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        void closeApp();
      }}
    >
      <IconClose size={size === 'sm' ? 16 : 20} strokeWidth={size === 'sm' ? 1.5 : 2} />
      {children}
    </Button>
  );
}

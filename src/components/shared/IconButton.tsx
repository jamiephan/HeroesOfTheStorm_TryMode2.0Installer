import type { ReactNode } from 'react';
import { Button, type ButtonProps } from 'react-bootstrap';

export interface IconButtonProps extends ButtonProps {
  icon: ReactNode;
}

/** Small Bootstrap button with a leading icon. */
export default function IconButton({ icon, children, className, ...rest }: IconButtonProps) {
  return (
    <Button
      size="sm"
      {...rest}
      className={`d-inline-flex align-items-center justify-content-center gap-1 ${className ?? ''}`.trim()}
    >
      {icon}
      <span>{children}</span>
    </Button>
  );
}

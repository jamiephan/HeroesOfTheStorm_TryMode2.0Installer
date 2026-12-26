import type { ReactNode } from 'react';
import { Button, type ButtonProps } from 'react-bootstrap';

interface IconOnlyButtonProps extends Omit<ButtonProps, 'children' | 'title' | 'aria-label'> {
  icon: ReactNode;
  /** Accessible name, also shown as the native tooltip. */
  label: string;
}

/** Bootstrap button that shows only an icon. */
export default function IconOnlyButton({ icon, label, className, ...rest }: IconOnlyButtonProps) {
  return (
    <Button
      {...rest}
      aria-label={label}
      title={label}
      className={`d-inline-flex align-items-center ${className ?? ''}`.trim()}
    >
      {icon}
    </Button>
  );
}

import type { ReactNode } from 'react';
import { Button, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { IconInfoCircle } from './Icons';

interface InfoTooltipProps {
  id: string;
  /** Accessible name of the info button. */
  label: string;
  children: ReactNode;
}

/** Info icon that explains the text next to it on hover or keyboard focus. */
export default function InfoTooltip({ id, label, children }: InfoTooltipProps) {
  return (
    <OverlayTrigger placement="top" overlay={<Tooltip id={id}>{children}</Tooltip>}>
      <Button
        variant="link"
        size="sm"
        aria-label={label}
        className="d-inline-flex align-items-center p-0 ms-1"
      >
        <IconInfoCircle />
      </Button>
    </OverlayTrigger>
  );
}

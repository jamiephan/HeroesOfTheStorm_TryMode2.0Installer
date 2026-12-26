import type { ReactNode } from 'react';
import { Spinner } from 'react-bootstrap';

/** Spinner with a short description of the work in progress. */
export default function LoadingMessage({ children }: { children: ReactNode }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <Spinner animation="border" size="sm" role="status" />
      <span>{children}</span>
    </div>
  );
}

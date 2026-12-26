import type { ReactNode } from 'react';
import { Dropdown } from 'react-bootstrap';

interface ActionMenuProps {
  id: string;
  /** Accessible name of the toggle, naming the row it acts on. */
  label: string;
  /** Visible content of the toggle. */
  toggle: ReactNode;
  disabled?: boolean;
  children: ReactNode;
}

/** Dropdown of actions for a table row. Pass `Dropdown.Item`s as children. */
export default function ActionMenu({ id, label, toggle, disabled, children }: ActionMenuProps) {
  return (
    <Dropdown align="end">
      <Dropdown.Toggle variant="primary" size="sm" id={id} aria-label={label} disabled={disabled}>
        {toggle}
      </Dropdown.Toggle>
      <Dropdown.Menu className="border border-1 border-primary">{children}</Dropdown.Menu>
    </Dropdown>
  );
}

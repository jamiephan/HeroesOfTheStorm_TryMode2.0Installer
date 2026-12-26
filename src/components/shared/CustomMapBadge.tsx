import { Badge } from 'react-bootstrap';

/** Marks a map slot that has a custom map installed. */
export default function CustomMapBadge({ className }: { className?: string }) {
  return (
    <Badge bg="light" text="dark" className={className}>
      Custom map
    </Badge>
  );
}

import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { useGlobalContext } from '../../context/GlobalContext';

interface ExternalLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children: ReactNode;
}

export default function ExternalLink({ href, children, onClick, ...rest }: ExternalLinkProps) {
  const { openExternalUrl } = useGlobalContext();

  return (
    <a
      {...rest}
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
        void openExternalUrl(href);
      }}
    >
      {children}
    </a>
  );
}

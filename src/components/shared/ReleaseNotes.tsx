import type { ReactNode } from 'react';
import Markdown, { type Components } from 'react-markdown';
import ExternalLink from './ExternalLink';

function Heading({ children }: { children?: ReactNode }) {
  return <h3 className="h6">{children}</h3>;
}

const COMPONENTS: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  // Links must open in the browser, not navigate the app window.
  a: ({ href, children }) =>
    href ? <ExternalLink href={href}>{children}</ExternalLink> : <>{children}</>,
};

/** GitHub release notes, rendered from Markdown. Raw HTML is not rendered. */
export default function ReleaseNotes({ children }: { children: string }) {
  return (
    <div className="release-notes-box overflow-auto border border-1 border-primary rounded p-3 small text-break">
      <Markdown components={COMPONENTS} disallowedElements={['img']}>
        {children}
      </Markdown>
    </div>
  );
}

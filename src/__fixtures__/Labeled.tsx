import type {ReactNode} from 'react';

/** Component with a displayName that differs from its function name. */
export function Labeled({children}: {children?: ReactNode}) {
  return <span>{children}</span>;
}
Labeled.displayName = 'FancyLabel';

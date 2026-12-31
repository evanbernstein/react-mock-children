import type {ReactNode} from 'react';

/** Container fixture that forwards its children. */
export function Panel({title, children}: {title: string; children?: ReactNode}) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

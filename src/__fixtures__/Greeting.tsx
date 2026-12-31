import type {ReactNode} from 'react';

/** Component the tests leave unmocked, to exercise the not-mocked error. */
export function Greeting({name, children}: {name: string; children?: ReactNode}) {
  return (
    <section>
      <h1>Hello, {name}</h1>
      {children}
    </section>
  );
}

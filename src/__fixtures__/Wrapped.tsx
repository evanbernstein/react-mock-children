import {forwardRef, memo} from 'react';

export type WrappedProps = {label: string};

/** Lets tests prove that a memo wrapper can be stubbed. */
export const MemoItem = memo(function MemoRow({label}: WrappedProps) {
  return <li>{label}</li>;
});

/** Lets tests prove that a forwardRef wrapper can be stubbed. */
export const ForwardRefItem = forwardRef<HTMLLIElement, WrappedProps>(function ForwardRefRow(
  {label},
  ref,
) {
  return <li ref={ref}>{label}</li>;
});

/** Lets tests prove that stubbing reaches through nested wrappers. */
export const MemoForwardRefItem = memo(
  forwardRef<HTMLLIElement, WrappedProps>(function MemoForwardRefRow({label}, ref) {
    return <li ref={ref}>{label}</li>;
  }),
);

/** Its comparison refuses every re-render, so tests can prove a stub still receives new props. */
export const FrozenMemoItem = memo(
  function FrozenMemoRow({label}: WrappedProps) {
    return <li>{label}</li>;
  },
  function alwaysEqual() {
    return true;
  },
);

/** Exported both bare and wrapped, so tests can prove the two share their rendered instances. */
export function SharedItem({label}: WrappedProps) {
  return <li>{label}</li>;
}

/** The wrapped export of SharedItem. */
export const MemoSharedItem = memo(SharedItem);

import {Suspense, use} from 'react';
import {Item} from './Item';

const neverResolves = new Promise<never>(() => {});

/** Suspends forever for label 'b', so a transition to 'b' never commits. */
function SuspendsForLabel({label}: {label: string}) {
  if (label === 'b') use(neverResolves);
  return null;
}

/** Parent that renders an Item beside a sibling that can suspend, to exercise renders React starts but does not commit. */
export function SuspendingItem({label}: {label: string}) {
  return (
    <Suspense fallback="loading">
      <Item label={label} />
      <SuspendsForLabel label={label} />
    </Suspense>
  );
}

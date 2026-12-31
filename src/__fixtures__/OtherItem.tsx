import type {ItemProps} from './Item';

/** A different component that shares the name "Item" with ./Item, to prove queries tell components apart by identity. */
export function Item({label}: ItemProps) {
  return <li>other {label}</li>;
}

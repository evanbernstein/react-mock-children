export type ItemProps = {
  label: string;
  onSelect?: () => void;
  details?: {count: number};
};

/** Leaf fixture whose props the tests inspect. */
export function Item({label}: ItemProps) {
  return <li>{label}</li>;
}

/** Leaf fixture that takes a prop of any shape, for tests about how props are compared. */
export function Detail({label}: {label: string; onSelect?: () => void; details?: unknown}) {
  return <p>{label}</p>;
}

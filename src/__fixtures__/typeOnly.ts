/** Takes checks that only the type checker reads, since running them would fail on purpose. */
export function typeOnly(_check: () => void) {}

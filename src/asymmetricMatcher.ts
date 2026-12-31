const asymmetricMatcherTag = Symbol.for('jest.asymmetricMatcher');

/** The parts of a matcher such as expect.any(String) that this library reads. */
export type AsymmetricMatcher = {
  $$typeof: symbol;
  sample?: unknown;
  toAsymmetricMatcher?: () => string;
  toString: () => string;
};

/** Recognizes Vitest and Jest matchers by their shared tag, since their classes are not exported. */
export function isAsymmetricMatcher(value: unknown): value is AsymmetricMatcher {
  return (
    typeof value === 'object' &&
    value !== null &&
    '$$typeof' in value &&
    value.$$typeof === asymmetricMatcherTag
  );
}

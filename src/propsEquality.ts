import {isValidElement} from 'react';
import {type MatcherState, expect} from 'vitest';
import {isAsymmetricMatcher} from './asymmetricMatcher.ts';
import {isPlainObject} from './plainObject.ts';

/** Vitest 5 does not export its Tester type by name, so it is read from a tester that Vitest exposes. */
type Tester = MatcherState['utils']['iterableEquality'];

/**
 * React elements carry development bookkeeping (which component created them) that differs between
 * two elements written identically, so only what a test can write is compared: type, key and props.
 */
const reactElementTester: Tester = function (first, second, customTesters) {
  if (!isValidElement(first) || !isValidElement(second)) return undefined;
  return (
    first.key === second.key &&
    this.equals(first.type, second.type, customTesters) &&
    this.equals(first.props, second.props, customTesters)
  );
};

/** Vitest's equality checks fields only, so this keeps a class instance from equalling a look-alike object. */
const sameConstructorTester: Tester = (first, second) =>
  typeof first === 'object' &&
  typeof second === 'object' &&
  first !== null &&
  second !== null &&
  !(isPlainObject(first) && isPlainObject(second)) &&
  first.constructor !== second.constructor
    ? false
    : undefined;

/** The one comparison behind the matchers and the queries, so that they never disagree about a prop. */
export function propsEqual(state: MatcherState, actual: unknown, expected: unknown): boolean {
  return state.equals(actual, expected, [
    ...state.customTesters,
    reactElementTester,
    sameConstructorTester,
    state.utils.iterableEquality,
  ]);
}

/** Named after the package, because Vitest adds every matcher to the `expect` that all tests share. */
const partialPropsMatcher = 'reactMockChildrenPartialProps';

// Vitest hands its equality only to matchers, so the queries get theirs by being one.
expect.extend({
  [partialPropsMatcher](this: MatcherState, props: unknown, partialProps: object) {
    const expected = isAsymmetricMatcher(partialProps)
      ? partialProps
      : expect.objectContaining(partialProps);
    return {
      pass: propsEqual(this, props, expected),
      message: () => 'Expected the props to contain the partial props.',
    };
  },
});

/** Whether the props include these, for picking one instance out of several. */
export function hasPartialProps(props: object, partialProps: object): boolean {
  const matchers = expect as unknown as Record<
    typeof partialPropsMatcher,
    (partialProps: object) => {asymmetricMatch: (props: object) => boolean}
  >;
  return matchers[partialPropsMatcher](partialProps).asymmetricMatch(props);
}

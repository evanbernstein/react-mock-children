import {isValidElement} from 'react';
import type {MatcherState} from 'vitest';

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
    this.equals(first.type, second.type, customTesters, true) &&
    this.equals(first.props, second.props, customTesters, true)
  );
};

/** Strict equality checks fields only, so this keeps a class instance from equalling a look-alike object. */
const sameConstructorTester: Tester = (first, second) =>
  typeof first === 'object' &&
  typeof second === 'object' &&
  first !== null &&
  second !== null &&
  first.constructor !== second.constructor
    ? false
    : undefined;

/** The testers that, added to a strict comparison, make it suit React props. */
export const propsTesters: Tester[] = [reactElementTester, sameConstructorTester];

import {isValidElement} from 'react';
import {isAsymmetricMatcher} from './asymmetricMatcher.ts';
import {isPlainObject} from './isPlainObject.ts';

/** Both sides of a failed comparison, reduced to what a diff should show. */
type Sides<Side = unknown> = {actual: Side; expected: Side};

/** The props an objectContaining checks, or undefined for any other value. */
function namedProps(expected: unknown): Record<string, unknown> | undefined {
  if (!isAsymmetricMatcher(expected) || expected.toString() !== 'ObjectContaining')
    return undefined;
  return isPlainObject(expected.sample) ? expected.sample : undefined;
}

/** JSX is a plain object too, but Vitest prints it as markup only while it is the original element. */
function isPropsLike(value: unknown): value is Record<string, unknown> {
  return isPlainObject(value) && !isValidElement(value);
}

/** Handles two objects key by key; a key is dropped when it is undefined here and missing there. */
function relevantEntries(
  actual: Record<string, unknown>,
  expected: Record<string, unknown>,
  ancestors: unknown[],
): Sides<Record<string, unknown>> {
  const sides: Sides<Record<string, unknown>> = {actual: {}, expected: {}};
  for (const key of new Set([...Object.keys(actual), ...Object.keys(expected)])) {
    const inActual = Object.hasOwn(actual, key);
    const inExpected = Object.hasOwn(expected, key);
    if (inActual && inExpected) {
      const relevant = relevantProps(actual[key], expected[key], ancestors);
      sides.actual[key] = relevant.actual;
      sides.expected[key] = relevant.expected;
    } else if (inActual && actual[key] !== undefined) {
      sides.actual[key] = actual[key];
    } else if (inExpected && expected[key] !== undefined) {
      sides.expected[key] = expected[key];
    }
  }
  return sides;
}

/**
 * Reduces a failed comparison to what the matchers compare, so the diff points at the real
 * difference: undefined against missing is left out, and objectContaining shows only the props it
 * names. `ancestors` holds the received objects being visited, to stop at one that contains itself.
 */
export function relevantProps(
  actual: unknown,
  expected: unknown,
  ancestors: unknown[] = [],
): Sides {
  if (ancestors.includes(actual)) return {actual, expected};
  const visited = [...ancestors, actual];
  const named = namedProps(expected);
  if (named && isPropsLike(actual)) {
    const checked = Object.entries(actual).filter(([key]) => Object.hasOwn(named, key));
    const relevant = relevantEntries(Object.fromEntries(checked), named, visited);
    // objectContaining does tell undefined from missing, so every prop it names stays.
    return {actual: relevant.actual, expected: {...named, ...relevant.expected}};
  }
  if (isPropsLike(actual) && isPropsLike(expected)) {
    return relevantEntries(actual, expected, visited);
  }
  if (Array.isArray(actual) && Array.isArray(expected)) {
    const pairs = actual
      .slice(0, expected.length)
      .map((item, index) => relevantProps(item, expected[index], visited));
    return {
      actual: [...pairs.map((pair) => pair.actual), ...actual.slice(pairs.length)],
      expected: [...pairs.map((pair) => pair.expected), ...expected.slice(pairs.length)],
    };
  }
  return {actual, expected};
}

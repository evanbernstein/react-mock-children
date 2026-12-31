import {inspect} from 'node:util';
import {isValidElement} from 'react';
import {type AsymmetricMatcher, isAsymmetricMatcher} from './asymmetricMatcher.ts';
import {enumerableKeys, isPlainObject} from './plainObject.ts';
import {type Component, componentName} from './registry.ts';

/** How many levels of nested props a message shows. */
const printedDepth = 4;

/**
 * Matchers print as their internals (sample, inverse, a symbol tag) under util.inspect, which
 * buries the part a failing test needs. Vitest's own readable form is `toAsymmetricMatcher()`
 * (`Any<Function>`); matchers that lack it only have a bare class name from `toString()`, so
 * their sample is appended.
 */
function describeMatcher(matcher: AsymmetricMatcher): string {
  if (matcher.toAsymmetricMatcher) return matcher.toAsymmetricMatcher();
  const name = matcher.toString();
  return matcher.sample === undefined ? name : `${name} ${format(matcher.sample)}`;
}

/** Makes inspect print this text as it is, without the quotes of a string. */
function printedAs(text: string): object {
  return {[inspect.custom]: () => text};
}

/** The name in a tag. React's own components, such as a fragment, are symbols. */
function tagName(type: unknown): string {
  if (typeof type === 'string') return type;
  return typeof type === 'symbol' ? (type.description ?? '') : componentName(type as Component);
}

/**
 * Copies plain objects and arrays, swapping what inspect prints as internals for readable text:
 * matchers, and JSX, whose elements lead to React's whole component tree. `ancestors` holds the
 * values being copied, to stop at one that contains itself and below the last level that is printed.
 */
function withReadableValues(value: unknown, ancestors: unknown[]): unknown {
  if (ancestors.includes(value)) return printedAs('[Circular]');
  if (ancestors.length > printedDepth) return value;
  const visited = [...ancestors, value];
  if (isAsymmetricMatcher(value)) return printedAs(describeMatcher(value));
  if (isValidElement(value)) {
    const key = value.key === null ? '' : ` key="${value.key}"`;
    const props = enumerableKeys(value.props as object).length
      ? ` ${format(value.props, visited)}`
      : '';
    return printedAs(`<${tagName(value.type)}${key}${props} />`);
  }
  if (Array.isArray(value)) return value.map((item) => withReadableValues(item, visited));
  if (isPlainObject(value)) {
    return Object.fromEntries(
      enumerableKeys(value).map((key) => [key, withReadableValues(value[key], visited)]),
    );
  }
  return value;
}

/** One-line rendering of props or a partial for error messages, so a failing query shows what it compared. */
function format(value: unknown, ancestors: unknown[] = []): string {
  return inspect(withReadableValues(value, ancestors), {
    depth: printedDepth - ancestors.length,
    compact: true,
    breakLength: Infinity,
  });
}

/** Lists what did render, so every error that concerns a component's instances shows their props alike. */
export function describeInstances(component: Component, rendered: {props: unknown}[]): string {
  const lines = rendered.map(({props}) => `  ${format(props)}`).join('\n');
  return `Rendered ${componentName(component)} instances:\n${lines}`;
}

/** Builds the error for a query whose match count was out of range; lists what did render so the test author can see why nothing matched. */
export function describeFailure(
  component: Component,
  partialProps: object | undefined,
  quantity: string,
  found: number,
  rendered: {props: object}[],
): string {
  const name = componentName(component);
  const matching = partialProps ? ` matching ${format(partialProps)}` : '';
  const header = `Expected ${quantity} rendered ${name}${matching}, found ${found}.`;
  if (rendered.length > 0) return `${header} ${describeInstances(component, rendered)}`;
  return `${header} No ${name} is rendered.`;
}

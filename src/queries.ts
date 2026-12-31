import {inspect} from 'node:util';
import {expect, vi} from 'vitest';
import {
  type Component,
  type RenderedElement,
  componentName,
  mountedElements,
  renderFunction,
  stubImplementations,
} from './registry.ts';

/** Props to match: keys must be real prop names, values may be asymmetric matchers. */
type PartialProps<Props> = {[Key in keyof Props]?: unknown};

const asymmetricMatcherTag = Symbol.for('jest.asymmetricMatcher');

type AsymmetricMatcher = {
  $$typeof: symbol;
  sample?: unknown;
  toAsymmetricMatcher?: () => string;
  toString: () => string;
};

/** Recognizes Vitest and Jest matchers by their shared tag, since their classes are not exported. */
function isAsymmetricMatcher(value: unknown): value is AsymmetricMatcher {
  return (
    typeof value === 'object' &&
    value !== null &&
    '$$typeof' in value &&
    value.$$typeof === asymmetricMatcherTag
  );
}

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

/** Copies plain objects and arrays, swapping each asymmetric matcher for a stand-in that inspect prints as readable text. */
function withReadableMatchers(value: unknown): unknown {
  if (isAsymmetricMatcher(value)) {
    const text = describeMatcher(value);
    return {[inspect.custom]: () => text};
  }
  if (Array.isArray(value)) return value.map(withReadableMatchers);
  if (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, withReadableMatchers(entry)]),
    );
  }
  return value;
}

/** One-line rendering of props or a partial for error messages, so a failing query shows what it compared. */
function format(value: unknown): string {
  return inspect(withReadableMatchers(value), {depth: 4, compact: true, breakLength: Infinity});
}

/** Every mounted stub of the component, in DOM order. */
function renderedOf(component: Component): RenderedElement<object>[] {
  const target = renderFunction(component);
  const elements = target && mountedElements.get(target);
  return [...(elements ?? [])].sort((first, second) =>
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );
}

/** How many matches each query accepts; the description is what its error message says it expected. */
type Allowed = {minimum: number; maximum: number; description: string};
const exactlyOne: Allowed = {minimum: 1, maximum: 1, description: '1'};
const atMostOne: Allowed = {minimum: 0, maximum: 1, description: 'at most 1'};
const atLeastOne: Allowed = {minimum: 1, maximum: Infinity, description: 'at least 1'};
const anyNumber: Allowed = {minimum: 0, maximum: Infinity, description: 'any number of'};

/** Finds the matching elements in DOM order, or throws a message naming the component when the count is outside `allowed`. */
function findMatches<Props>(
  component: Component<Props>,
  partialProps: PartialProps<Props> | undefined,
  allowed: Allowed,
): RenderedElement<Props>[] {
  const rendered = renderedOf(component);
  const matcher = partialProps ? expect.objectContaining(partialProps as object) : undefined;
  const matches = rendered.filter(({props}) => !matcher || matcher.asymmetricMatch(props));
  if (matches.length < allowed.minimum || matches.length > allowed.maximum) {
    throw new Error(
      describeFailure(component, partialProps, allowed.description, matches.length, rendered),
    );
  }
  return matches as RenderedElement<Props>[];
}

/** True when the component's current mock implementation is one mockChildren installed. */
export function hasStub(component: Component): boolean {
  const target = renderFunction(component);
  if (!vi.isMockFunction(target)) return false;
  const implementation = target.getMockImplementation();
  return implementation !== undefined && stubImplementations.has(implementation);
}

/** Lists what did render, so every error that concerns a component's instances shows their props alike. */
export function describeInstances(component: Component, rendered: {props: unknown}[]): string {
  const lines = rendered.map(({props}) => `  ${format(props)}`).join('\n');
  return `Rendered ${componentName(component)} instances:\n${lines}`;
}

/** Builds the error for a query whose match count was out of range; lists what did render so the test author can see why nothing matched. */
export function describeFailure<Props>(
  component: Component<Props>,
  partialProps: PartialProps<Props> | undefined,
  quantity: string,
  found: number,
  rendered: {props: object}[],
): string {
  const name = componentName(component);
  const matching = partialProps ? ` matching ${format(partialProps)}` : '';
  const header = `Expected ${quantity} rendered ${name}${matching}, found ${found}.`;
  if (rendered.length > 0) return `${header} ${describeInstances(component, rendered)}`;
  const hint = hasStub(component) ? '' : ` Did you call mockChildren(${name})?`;
  return `${header} No ${name} is rendered.${hint}`;
}

/** Returns the one rendered child matching the partial props; throws on zero or several, so a test never acts on the wrong instance. */
export function getRendered<Props>(
  component: Component<Props>,
  partialProps?: PartialProps<NoInfer<Props>>,
): RenderedElement<Props> {
  return findMatches(component, partialProps, exactlyOne)[0] as RenderedElement<Props>;
}

/** Returns the one matching child or null, for asserting absence; throws if several match. */
export function queryRendered<Props>(
  component: Component<Props>,
  partialProps?: PartialProps<NoInfer<Props>>,
): RenderedElement<Props> | null {
  return findMatches(component, partialProps, atMostOne)[0] ?? null;
}

/** Returns every matching child in DOM order; throws if none match. */
export function getAllRendered<Props>(
  component: Component<Props>,
  partialProps?: PartialProps<NoInfer<Props>>,
): RenderedElement<Props>[] {
  return findMatches(component, partialProps, atLeastOne);
}

/** Returns every matching child in DOM order, possibly none. */
export function queryAllRendered<Props>(
  component: Component<Props>,
  partialProps?: PartialProps<NoInfer<Props>>,
): RenderedElement<Props>[] {
  return findMatches(component, partialProps, anyNumber);
}

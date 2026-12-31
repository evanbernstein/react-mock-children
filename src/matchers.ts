import type {MatcherState} from 'vitest';
import {describeFailure} from './messages.ts';
import {propsEqual} from './propsEquality.ts';
import {getRendered, queryAllRendered, requireStub} from './queries.ts';
import {type Component, componentName} from './registry.ts';
import {relevantProps} from './relevantProps.ts';

/** A negated props matcher could mean none, several or different props, so the test has to say which. */
function rejectNegation(state: MatcherState, matcher: string, component: Component): void {
  if (!state.isNot) return;
  throw new Error(
    `.not.${matcher} is ambiguous. Use .not.toBeRendered() or queryRendered(${componentName(component)}, partialProps).`,
  );
}

/** The outcome of comparing props, carrying both sides so Vitest can print their diff. */
function compareProps(
  state: MatcherState,
  component: Component,
  actual: unknown,
  expected: unknown,
) {
  const pass = propsEqual(state, actual, expected);
  return {
    pass,
    message: () => `Expected the props of ${componentName(component)} to equal the expected props.`,
    ...(pass ? {actual, expected} : relevantProps(actual, expected)),
  };
}

/** Asserts on the props of the only instance. */
export function toBeRenderedWith(this: MatcherState, component: Component, expected: unknown) {
  requireStub(component);
  rejectNegation(this, 'toBeRenderedWith', component);
  return compareProps(this, component, getRendered(component).props, expected);
}

/** Asserts on the props of every instance at once, for parents that render a list. */
export function toBeRenderedWithEach(
  this: MatcherState,
  component: Component,
  expected: unknown[],
) {
  requireStub(component);
  rejectNegation(this, 'toBeRenderedWithEach', component);
  const actual = queryAllRendered(component).map(({props}) => props);
  return compareProps(this, component, actual, expected);
}

/** Asserts presence, or with `.not` absence, whatever the props. */
export function toBeRendered(this: MatcherState, component: Component) {
  const rendered = queryAllRendered(component);
  return {
    pass: rendered.length > 0,
    message: () =>
      describeFailure(
        component,
        undefined,
        this.isNot ? 'no' : 'at least 1',
        rendered.length,
        rendered,
      ),
  };
}

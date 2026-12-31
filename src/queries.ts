import {vi} from 'vitest';
import {describeFailure} from './messages.ts';
import {hasPartialProps} from './propsEquality.ts';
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

/** Every mounted stub of the component, in DOM order. */
function renderedOf(component: Component): RenderedElement<object>[] {
  const elements = mountedElements.get(requireStub(component)) ?? [];
  return [...elements].sort((first, second) =>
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
  const matches = rendered.filter(
    ({props}) => !partialProps || hasPartialProps(props, partialProps),
  );
  if (matches.length < allowed.minimum || matches.length > allowed.maximum) {
    throw new Error(
      describeFailure(component, partialProps, allowed.description, matches.length, rendered),
    );
  }
  return matches as RenderedElement<Props>[];
}

/**
 * A component without a stub never records an instance, so without this check a forgotten
 * mockChildren call would make every check that the component is absent pass. Returns the function
 * its instances are recorded under.
 */
export function requireStub(component: Component): Component {
  const target = renderFunction(component);
  const implementation = vi.isMockFunction(target) ? target.getMockImplementation() : undefined;
  if (target && implementation && stubImplementations.has(implementation)) return target;
  const name = componentName(component);
  throw new Error(`${name} is not stubbed. Did you call mockChildren(${name})?`);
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

import {getConfig} from '@testing-library/react';
import type {ReactElement, ReactNode} from 'react';
import {
  Fragment,
  cloneElement,
  createElement,
  isValidElement,
  useCallback,
  useLayoutEffect,
  useRef,
} from 'react';
import {beforeAll, beforeEach, vi} from 'vitest';
import {
  type Component,
  type RenderedElement,
  componentName,
  mountedElements,
  renderFunction,
  stubImplementations,
} from './registry.ts';
import {forgetPendingCallbacks, rememberActEnvironment} from './triggerCallback.ts';

/**
 * Installs a recording stub on each automocked component, so the test can render a parent
 * with its children replaced and assert on the exact props each child received.
 * Call it at the top level of a test file. The plugin adds the `vi.mock(path)` each component needs;
 * without the plugin, write those calls yourself.
 */
export function mockChildren(...components: Component[]): void {
  // Check every component before installing any, so one error lists them all and nothing is half set up.
  const unmocked = components.filter((component) => !vi.isMockFunction(renderFunction(component)));
  if (unmocked.length > 0) throw new Error(describeUnmocked(unmocked.map(componentName)));
  const installStubs = () => {
    for (const component of components) installStub(component);
  };
  // Installing now covers renders that happen before the first test (beforeAll, module scope).
  installStubs();
  beforeAll(rememberActEnvironment);
  beforeEach(() => {
    // Installing per test too survives mock configs that reset implementations between tests.
    installStubs();
    forgetPendingCallbacks();
  });
}

/** Names the unmocked components in one sentence and shows both fixes: the plugin, and the vi.mock line for a test without it. */
function describeUnmocked(names: string[]): string {
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const verb = names.length === 1 ? 'is' : 'are';
  const path = names.length === 1 ? `exports ${names[0]}` : 'exports each';
  return `mockChildren: ${list} ${verb} not mocked. Add mockChildrenPlugin() from 'react-mock-children/plugin' to your Vitest config, or add vi.mock('<path to the module that ${path}>') at the top of the test file, before mockChildren.`;
}

/** React's own objects that it renders as children. Others, such as a memo component, it rejects. */
const renderableTypes: unknown[] = [
  Symbol.for('react.transitional.element'),
  Symbol.for('react.portal'),
  Symbol.for('react.lazy'),
  Symbol.for('react.context'),
];

/** The lists that can be read more than once, unlike a generator. */
function isList(value: unknown): value is Iterable<unknown> {
  return Array.isArray(value) || value instanceof Map || value instanceof Set;
}

/**
 * Whether React renders the children of this element itself, as for a tag or a fragment. A component
 * gets its children as a prop, and may well take ones that React can't render.
 */
function isTag(value: unknown): value is ReactElement<{children?: unknown}> {
  return isValidElement(value) && ['string', 'symbol'].includes(typeof value.type);
}

/** Whether React can render this. Objects that it can are its own, lists and promises. */
function isRenderable(value: unknown): boolean {
  if (isList(value)) return [...value].every(isRenderable);
  if (isTag(value)) return isRenderable(value.props.children);
  if (typeof value === 'object' && value !== null) {
    if ('$$typeof' in value) return renderableTypes.includes(value.$$typeof);
    return Symbol.iterator in value || 'then' in value;
  }
  return typeof value !== 'function' && typeof value !== 'symbol';
}

/**
 * Leaves out children that only the real component can render, such as a function or the object in
 * `<Trans>Hello {{name}}</Trans>`, because React would fail the whole parent for them.
 */
function renderableChildren(children: unknown): ReactNode {
  if (isRenderable(children)) return children as ReactNode;
  if (isTag(children)) {
    return cloneElement(children, undefined, renderableChildren(children.props.children));
  }
  if (!isList(children)) return null;
  // Passed one by one, as JSX passes them, so React doesn't ask for keys.
  return createElement(Fragment, null, ...[...children].map(renderableChildren));
}

/** Renders the recording element for one stub; a module-level component so hooks and refs behave normally. */
function RecordingChild({
  name,
  component,
  childProps,
}: {
  name: string;
  component: Component;
  childProps: {children?: ReactNode};
}) {
  const latestProps = useRef<object>({});
  // Committed props, not render-phase props: a render React discards must not leak into queries.
  // Spreading drops React's dev-only non-enumerable `key` warning getter, which would log
  // "key is not a prop" whenever a diff printer reads the props.
  useLayoutEffect(() => {
    latestProps.current = {...childProps};
  });
  // Stable so React attaches once per mount and runs the cleanup on unmount.
  const register = useCallback(
    (element: HTMLElement | null) => {
      if (!element) return;
      let elements = mountedElements.get(component);
      if (!elements) {
        elements = new Set();
        mountedElements.set(component, elements);
      }
      const rendered = withProps(element, latestProps);
      elements.add(rendered);
      return () => {
        elements.delete(rendered);
      };
    },
    [component],
  );
  return (
    <div {...{[getConfig().testIdAttribute]: name}} ref={register}>
      {renderableChildren(childProps.children)}
    </div>
  );
}

/**
 * Adds the `props` that queries promise on a stub's element. A getter, so an element found before
 * a re-render reports the props from after it. Configurable, because StrictMode attaches refs twice.
 */
function withProps(
  element: HTMLElement,
  latestProps: {readonly current: object},
): RenderedElement<object> {
  return Object.defineProperty(element, 'props', {
    configurable: true,
    get: () => latestProps.current,
  }) as RenderedElement<object>;
}

/** Gives one automocked component its recording implementation and remembers that implementation as a stub. */
function installStub(component: Component): void {
  const name = componentName(component);
  // mockChildren only installs on components whose render function it has found to be a mock.
  const target = renderFunction(component) as (props: {children?: ReactNode}) => unknown;
  const implementation = (childProps: {children?: ReactNode}) => (
    <RecordingChild name={name} component={target} childProps={childProps} />
  );
  stubImplementations.add(implementation);
  vi.mocked(target).mockImplementation(implementation);
}

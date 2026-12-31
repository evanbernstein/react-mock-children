import {getConfig} from '@testing-library/react';
import type {ReactNode} from 'react';
import {useCallback, useLayoutEffect, useRef} from 'react';
import {beforeEach, vi} from 'vitest';
import {
  type Component,
  type RenderedElement,
  componentName,
  mountedElements,
  renderFunction,
  stubImplementations,
} from './registry.ts';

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
  // Installing now covers renders that happen before the first test (beforeAll, module scope).
  for (const component of components) installStub(component);
  // Installing per test too survives mock configs that reset implementations between tests.
  beforeEach(() => {
    for (const component of components) installStub(component);
  });
}

/** Names the unmocked components in one sentence and shows the vi.mock line that fixes them. */
function describeUnmocked(names: string[]): string {
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const verb = names.length === 1 ? 'is' : 'are';
  const path = names.length === 1 ? `exports ${names[0]}` : 'exports each';
  return `mockChildren: ${list} ${verb} not mocked. Add vi.mock('<path to the module that ${path}>') at the top of the test file, before mockChildren.`;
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
      {childProps.children}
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

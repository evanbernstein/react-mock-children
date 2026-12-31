/**
 * Shared state between the stubs that mockChildren installs and the queries that read them.
 * Kept in its own module because both sides need it.
 */

/**
 * Any React component that is callable by its type: a function component, or a memo or forwardRef
 * wrapper. Props default to `never` so every component is assignable to the registry's untyped storage.
 */
export type Component<Props = never> = (props: Props) => unknown;

/** A stub's DOM element, carrying the latest props its component received, so one value can be both clicked and asserted on. */
export type RenderedElement<Props> = HTMLElement & {readonly props: Props};

/** Mounted stub elements per render function; this is the lookup index queries start from, so it needs no DOM search. */
export const mountedElements = new WeakMap<Component, Set<RenderedElement<object>>>();

/** The implementations installStub creates, so queries can tell a stub from a forgotten mockChildren call or a user-supplied implementation. */
export const stubImplementations = new WeakSet<object>();

/**
 * The function React calls to render a component, which is what gets mocked and what identifies
 * its instances: memo and forwardRef wrappers are objects that only hold it. Undefined when there
 * is none.
 */
export function renderFunction(component: unknown): Component | undefined {
  let current = component;
  while (typeof current === 'object' && current !== null) {
    if ('type' in current) current = current.type;
    else if ('render' in current) current = current.render;
    else return undefined;
  }
  return typeof current === 'function' ? (current as Component) : undefined;
}

/**
 * Name used for the stub's test id and in error messages; displayName wins because it is what React
 * tooling shows. Automocking drops a displayName set on a wrapper, so the stub of an automocked
 * wrapper is named by its inner function. A wrong import can leave the component undefined.
 */
export function componentName(component: Component | null | undefined): string {
  if (component === undefined || component === null) return String(component);
  const {displayName} = component as {displayName?: string};
  const inner = renderFunction(component) as {displayName?: string; name?: string} | undefined;
  return displayName || inner?.displayName || inner?.name || 'AnonymousComponent';
}

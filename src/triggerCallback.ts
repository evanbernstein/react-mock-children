import {act, render} from '@testing-library/react';
import {describeInstances} from './messages.ts';
import {getRendered} from './queries.ts';
import {type Component, componentName} from './registry.ts';

type AnyFunction = (...args: never[]) => unknown;

/** The props that can be called, optional ones included, so the rest are rejected at compile time. */
type FunctionPropName<Props> = {
  [Key in keyof Props]-?: NonNullable<Props[Key]> extends AnyFunction ? Key : never;
}[keyof Props];

/** The signature of a callable prop, without the undefined that optionality adds. */
type FunctionProp<Props, Name extends keyof Props> = Extract<NonNullable<Props[Name]>, AnyFunction>;

/** Recognizes anything awaitable, since a callback may return a promise from another library. */
function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as {then?: unknown} | null | undefined)?.then === 'function';
}

/** React's switch for warning about updates outside act. */
const reactGlobal = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};

/** The value of React's switch outside of any test. */
let actEnvironment: boolean | undefined;

/** Reads React's switch before the first test, because during one, waitFor or a callback may have it off. */
export function rememberActEnvironment(): void {
  actEnvironment = reactGlobal.IS_REACT_ACT_ENVIRONMENT;
}

/** A mark for each async callback that hasn't finished. */
const pendingCallbacks = new Set<symbol>();

/**
 * Puts React's switch back for the next test. The last one leaves it off when a callback never
 * finished, or when one finished inside a waitFor, which then restores what it had found.
 */
export function forgetPendingCallbacks(): void {
  pendingCallbacks.clear();
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
}

/**
 * Puts all of React's unfinished work on the page. Work that started outside act stays outside it
 * until some root updates inside act, so an empty root does that.
 */
async function renderInAct(): Promise<void> {
  await act(async () => {
    render(null, {container: document.createElement('div')}).unmount();
  });
}

/** The renderInAct that is running, if any. */
let rendering: Promise<void> | undefined;

/**
 * Waits until the updates of a finished callback are on the page. An act of the test's own does that
 * when it ends, and a second one could outlast it; Testing Library's act turns the switch on.
 */
async function finishRendering(): Promise<void> {
  // One at a time. An error in another callback's update belongs to that callback.
  while (rendering) await rendering.catch(() => {});
  if (reactGlobal.IS_REACT_ACT_ENVIRONMENT) return;
  rendering = renderInAct();
  try {
    await rendering;
  } finally {
    rendering = undefined;
  }
}

/**
 * Lets React work without act until the callback finishes, as Testing Library does while it waits.
 * An open act would hold back every other update on the page until then, or for good.
 */
async function finish(callback: PromiseLike<unknown>): Promise<unknown> {
  const pending = Symbol('pending callback');
  pendingCallbacks.add(pending);
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    const result = await callback;
    await finishRendering();
    return result;
  } catch (error) {
    // The parent may have shown the failure. A render that fails too must not hide the first error.
    await finishRendering().catch(() => {});
    throw error;
  } finally {
    if (pendingCallbacks.delete(pending) && pendingCallbacks.size === 0) {
      reactGlobal.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
    }
  }
}

/**
 * Calls a function the parent passed to its only rendered child, as the child would, inside act so
 * the parent's updates are on screen afterwards. Await the result when the callback is async.
 */
export function triggerCallback<Props, Name extends FunctionPropName<NoInfer<Props>> & keyof Props>(
  component: Component<Props>,
  name: Name,
  ...args: Parameters<FunctionProp<NoInfer<Props>, Name>>
): ReturnType<FunctionProp<NoInfer<Props>, Name>> {
  const element = getRendered(component);
  const callback = (element.props as Record<PropertyKey, unknown>)[name];
  if (typeof callback !== 'function') {
    throw new Error(
      `triggerCallback: ${componentName(component)} has no function prop '${String(name)}'. ${describeInstances(component, [element])}`,
    );
  }
  let result: unknown;
  // A block body: handing act the promise would turn this into an async act that nothing awaits.
  act(() => {
    result = callback(...args);
  });
  if (isThenable(result)) result = finish(result);
  return result as ReturnType<FunctionProp<Props, Name>>;
}

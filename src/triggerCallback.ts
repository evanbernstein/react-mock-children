import {act} from '@testing-library/react';
import {describeInstances, getRendered} from './queries.ts';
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
  if (isThenable(result)) {
    const pending = result;
    // A second act, opened before the callback resumes, covers the updates it makes after an await.
    result = new Promise((resolve, reject) => {
      act(async () => pending).then(resolve, reject);
    });
  }
  return result as ReturnType<FunctionProp<Props, Name>>;
}

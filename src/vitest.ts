import type {JSX, ReactNode} from 'react';
import {type Assertion, expect} from 'vitest';
import {toBeRendered, toBeRenderedWith, toBeRenderedWithEach} from './matchers.ts';

expect.extend({toBeRendered, toBeRenderedWith, toBeRenderedWithEach});

/** The component matchers as a test sees them, with expected props typed from the component. */
type ComponentMatchers<Props> = {
  /** Passes when exactly one instance is rendered and its props strictly equal these. */
  toBeRenderedWith: (props: Props) => void;
  /** Passes when the props of every instance, in DOM order, strictly equal these. */
  toBeRenderedWithEach: (props: Props[]) => void;
  /** Passes when at least one instance is rendered. */
  toBeRendered: () => void;
};

/** What expect() returns for a component: the usual assertions plus the component matchers. */
type ComponentAssertion<Props> = Assertion &
  ComponentMatchers<Props> & {not: ComponentMatchers<Props>};

/**
 * JSX.Element is listed although ReactNode covers it: overload resolution first asks for a strict
 * subtype, which JSX.Element is not because of its `any` type arguments, and the built-in expect
 * would win.
 */
type Rendered = ReactNode | JSX.Element;

declare module 'vitest' {
  /**
   * An overload of expect, not an addition to Matchers: Vitest 4 and 5 declare different type
   * parameters on Matchers, so one augmentation of that interface cannot serve both.
   */
  interface ExpectStatic {
    // The default types a component without props, which gives the compiler nothing to infer from.
    // biome-ignore lint/style/useShorthandFunctionType: a function type cannot merge into ExpectStatic.
    <Props extends object = Record<string, never>>(
      actual: (props: Props) => Rendered | Promise<Rendered>,
      message?: string,
    ): ComponentAssertion<Props>;
  }
}

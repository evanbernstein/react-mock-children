import {act, configure, getConfig, render, screen} from '@testing-library/react';
import {type FunctionComponent, StrictMode, memo, startTransition} from 'react';
import {Greeting} from './__fixtures__/Greeting';
import {Item} from './__fixtures__/Item';
import {ItemList} from './__fixtures__/ItemList';
import {Labeled} from './__fixtures__/Labeled';
import {Panel} from './__fixtures__/Panel';
import {SuspendingItem} from './__fixtures__/SuspendingItem';
import {
  ForwardRefItem,
  FrozenMemoItem,
  MemoForwardRefItem,
  MemoItem,
  MemoSharedItem,
  SharedItem,
  type WrappedProps,
} from './__fixtures__/Wrapped';
import {getRendered, mockChildren, queryAllRendered} from './index';

vi.mock('./__fixtures__/Item');
vi.mock('./__fixtures__/Panel');
vi.mock('./__fixtures__/Labeled');
vi.mock('./__fixtures__/Wrapped');

mockChildren(
  Item,
  Panel,
  Labeled,
  MemoItem,
  ForwardRefItem,
  MemoForwardRefItem,
  FrozenMemoItem,
  MemoSharedItem,
);

/** A wrapper that no vi.mock covers, for the error that names it. */
const UnmockedItem = memo(function UnmockedRow() {
  return null;
});

/** An unmocked wrapper whose displayName differs from its inner function's name. */
const UnmockedNamedItem = memo(function UnmockedNamedRow() {
  return null;
});
UnmockedNamedItem.displayName = 'FancyRow';

/** Labels of every rendered Item in DOM order, so tests compare instances by the prop that identifies them. */
function renderedLabels() {
  return queryAllRendered(Item).map((element) => element.props.label);
}

describe('mockChildren', () => {
  /** Guards against silently rendering a real component the test believed was mocked. */
  it('throws for a component that was not mocked, naming it and pointing at vi.mock', () => {
    expect(() => mockChildren(Greeting)).toThrow(
      /mockChildren: Greeting is not mocked\. Add vi\.mock\('<path to the module that exports Greeting>'\)/,
    );
  });

  /** Listing every unmocked component at once saves a fix-and-rerun cycle per component. */
  it('names every unmocked component in one error', () => {
    expect(() => mockChildren(Greeting, Item, ItemList)).toThrow(
      /mockChildren: Greeting and ItemList are not mocked\. Add vi\.mock\('<path to the module that exports each>'\)/,
    );
  });

  /** Whatever a parent nests inside a mocked child must stay reachable from the test. */
  it('renders the children passed to a stub', () => {
    render(<Panel title="Hello">inner</Panel>);

    expect(getRendered(Panel).textContent).toBe('inner');
  });

  /** The test id labels a stub in debug output, so it must be the name React tooling shows. */
  it('prefers displayName over name for the test id', () => {
    render(<Labeled>text</Labeled>);

    expect(screen.getByTestId('FancyLabel').textContent).toBe('text');
    expect(screen.queryByTestId('Labeled')).toBeNull();
  });

  /** A project with a custom testIdAttribute must see stubs labeled the same way as its own elements. */
  it('uses the configured Testing Library testIdAttribute', () => {
    const original = getConfig().testIdAttribute;
    configure({testIdAttribute: 'data-test'});
    try {
      render(<Panel title="Hello">inner</Panel>);

      expect(screen.getByTestId('Panel').getAttribute('data-test')).toBe('Panel');
    } finally {
      configure({testIdAttribute: original});
    }
  });

  describe('props tracking', () => {
    /** Tests assert on which instance got which props, so DOM order must be preserved. */
    it('tracks props per instance in DOM order', () => {
      render(<ItemList labels={['a', 'b', 'c']} />);

      expect(renderedLabels()).toEqual(['a', 'b', 'c']);
    });

    /** Re-renders must expose the newest props, not the first render's. */
    it('shows the latest props after a rerender', () => {
      const {rerender} = render(<ItemList labels={['a']} />);
      rerender(<ItemList labels={['z']} />);

      expect(renderedLabels()).toEqual(['z']);
    });

    /** Tests often hold an element across an update, so its props must follow the re-render. */
    it('updates the props of an element found before a rerender', () => {
      const {rerender} = render(<Item label="before" />);
      const element = getRendered(Item);
      rerender(<Item label="after" />);

      expect(element.props.label).toBe('after');
    });

    /** StrictMode attaches each ref twice, which must neither throw nor record the instance twice. */
    it('records one instance under StrictMode', () => {
      render(<Item label="strict" />, {wrapper: StrictMode});

      expect(getRendered(Item).props.label).toBe('strict');
    });

    /** A transition that suspends renders the child with new props but never commits them, so queries must still see the committed props. */
    it('ignores props from a render that suspended and was not committed', () => {
      const {rerender} = render(<SuspendingItem label="a" />);
      act(() => {
        startTransition(() => rerender(<SuspendingItem label="b" />));
      });

      expect(getRendered(Item).props.label).toBe('a');
    });

    /** Stale instances must not satisfy queries, otherwise removed children look present. */
    it('drops an unmounted instance from queries', () => {
      const {rerender} = render(<ItemList labels={['a', 'b']} />);
      rerender(<ItemList labels={['b']} />);

      expect(renderedLabels()).toEqual(['b']);
    });
  });

  describe('props fidelity', () => {
    /** Callback props must be the exact function passed, so tests can call or compare them. */
    it('keeps function identity', () => {
      const onSelect = vi.fn();
      render(<Item label="a" onSelect={onSelect} />);

      expect(getRendered(Item).props.onSelect).toBe(onSelect);
    });

    /** toStrictEqual must tell an explicit undefined from an absent prop. */
    it('distinguishes a prop set to undefined from a missing prop', () => {
      render(
        <>
          <Item label="explicit" onSelect={undefined} />
          <Item label="missing" />
        </>,
      );
      const [explicit, missing] = queryAllRendered(Item).map((element) => element.props);

      expect(explicit).toStrictEqual({label: 'explicit', onSelect: undefined});
      expect(missing).toStrictEqual({label: 'missing'});
    });

    /** Nested objects must be passed through untouched. */
    it('keeps nested objects intact', () => {
      const details = {count: 3};
      render(<Item label="a" details={details} />);

      expect(getRendered(Item).props.details).toBe(details);
    });
  });

  describe('memo and forwardRef wrappers', () => {
    const wrappers: [string, FunctionComponent<WrappedProps>][] = [
      ['MemoRow', MemoItem],
      ['ForwardRefRow', ForwardRefItem],
      ['MemoForwardRefRow', MemoForwardRefItem],
    ];

    /** Wrapped children are common, so they must be stubbed and queryable like plain ones. */
    it.each(wrappers)('stubs the wrapper around %s', (_, Wrapper) => {
      render(<Wrapper label="wrapped" />);

      expect(getRendered(Wrapper).props.label).toBe('wrapped');
    });

    /** A stubbed wrapper with no instance must not send the reader after a missing mockChildren call. */
    it.each(wrappers)('omits the mockChildren hint for stubbed %s', (name, Wrapper) => {
      expect(() => getRendered(Wrapper)).toThrow(new RegExp(`No ${name} is rendered\\.$`));
    });

    /** Memoization must not leave a stub showing stale props, even under a custom comparison. */
    it.each([
      ['default', MemoItem],
      ['custom', FrozenMemoItem],
    ])('shows the latest props of a memo stub with the %s comparison', (_, Wrapper) => {
      const {rerender} = render(<Wrapper label="before" />);
      rerender(<Wrapper label="after" />);

      expect(getRendered(Wrapper).props.label).toBe('after');
    });

    /** A wrapper has no function name of its own, so the error must borrow the inner one. */
    it('names an unmocked wrapper by its inner function', () => {
      expect(() => mockChildren(UnmockedItem)).toThrow(/mockChildren: UnmockedRow is not mocked\./);
    });

    /** A displayName set on the wrapper is what React tooling shows, so it must be used. */
    it('prefers the displayName of the wrapper', () => {
      expect(() => mockChildren(UnmockedNamedItem)).toThrow(
        /mockChildren: FancyRow is not mocked\./,
      );
    });

    /** The bare and wrapped exports run the same mock, so either one must find the instance. */
    it('shares instances between a component and its memo wrapper', () => {
      render(<MemoSharedItem label="shared" />);

      expect(getRendered(SharedItem)).toBe(getRendered(MemoSharedItem));
    });
  });

  /** React 19 dev builds define a warning getter for key; recorded props must be a copy without it, or printing them logs "key is not a prop". */
  it('records props without the dev-only key getter of a keyed stub', () => {
    render(<ItemList labels={['a']} />);

    expect(Object.getOwnPropertyDescriptor(getRendered(Item).props, 'key')).toBeUndefined();
  });
});

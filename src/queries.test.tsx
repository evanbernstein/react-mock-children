import {render} from '@testing-library/react';
import {Detail} from './__fixtures__/Detail';
import {Greeting} from './__fixtures__/Greeting';
import {Item} from './__fixtures__/Item';
import {Item as OtherItem} from './__fixtures__/OtherItem';
import {Panel} from './__fixtures__/Panel';
import {getAllRendered, getRendered, mockChildren, queryAllRendered, queryRendered} from './index';

vi.mock('./__fixtures__/Detail');
vi.mock('./__fixtures__/Item');
vi.mock('./__fixtures__/OtherItem');
vi.mock('./__fixtures__/Panel');

mockChildren(Detail, Item, OtherItem, Panel);

/** A parent, because React records on JSX which component created it, and a test's own JSX has none. */
function BoldPanel() {
  return (
    <Panel title="t">
      <b>hi</b>
    </Panel>
  );
}

describe('queries', () => {
  describe('with three items rendered', () => {
    // Their props differ in a way the partial-matching tests can select on.
    beforeEach(() => {
      render(
        <>
          <Item label="a" details={{count: 1}} onSelect={() => {}} />
          <Item label="b" details={{count: 2}} />
          <Item label="c" details={{count: 2}} />
        </>,
      );
    });

    /** Proves a misspelled prop key in a partial is caught at compile time. */
    it('rejects a partial with a non-existent prop key', () => {
      // @ts-expect-error nonexistent is not a prop of Item
      expect(queryRendered(Item, {nonexistent: 1})).toBeNull();
    });

    describe('partial props matching', () => {
      /** The common case: pick a child by one identifying prop without spelling out every prop. */
      it('matches on a subset of props', () => {
        expect(getRendered(Item, {label: 'b'}).props.details).toStrictEqual({count: 2});
      });

      /** Nested objects are matched partially too, so tests need not repeat whole objects. */
      it('matches nested partial values', () => {
        expect(getAllRendered(Item, {details: {count: 2}})).toHaveLength(2);
      });

      /** Asymmetric matchers let a test select on props it cannot construct, like callbacks. */
      it('supports asymmetric matchers', () => {
        expect(getRendered(Item, {onSelect: expect.any(Function)}).props.label).toBe('a');
      });
    });

    describe('getRendered', () => {
      /** A zero-match get must fail loudly and say what was found instead. */
      it('throws for no match and lists rendered instances', () => {
        expect(() => getRendered(Item, {label: 'zzz'})).toThrow(
          /Expected 1 rendered Item matching \{ label: 'zzz' \}, found 0\. Rendered Item instances:\n {2}\{ label: 'a', details: \{ count: 1 \}, onSelect: \[Function/,
        );
      });

      /** Asymmetric matchers in the partial must print as their readable form, not as matcher internals. */
      it('prints asymmetric matchers readably in the matching clause', () => {
        expect(() =>
          getRendered(Item, {
            label: 'zzz',
            onSelect: expect.any(Function),
            details: expect.objectContaining({count: 9}),
          }),
        ).toThrow(
          /matching \{ label: 'zzz', onSelect: Any<Function>, details: ObjectContaining \{ count: 9 \} \}, found 0\./,
        );
      });

      /** An ambiguous get must fail instead of silently picking the first. */
      it('throws for more than one match', () => {
        expect(() => getRendered(Item, {details: {count: 2}})).toThrow(
          /Expected 1 rendered Item matching \{ details: \{ count: 2 \} \}, found 2\./,
        );
      });

      /** Without a partial the message must not claim to be matching something. */
      it('omits the matching clause when no partial props are given', () => {
        expect(() => getRendered(Item)).toThrow(/Expected 1 rendered Item, found 3\./);
      });
    });

    describe('queryRendered', () => {
      /** query* is for asserting absence, so no match is null rather than an error. */
      it('returns null for no match', () => {
        expect(queryRendered(Item, {label: 'zzz'})).toBeNull();
      });

      /** Exactly one match returns the element. */
      it('returns the single match', () => {
        const element = queryRendered(Item, {label: 'a'});

        expect(element?.props.label).toBe('a');
      });

      /** Ambiguity is still an error for query*. */
      it('throws for more than one match', () => {
        expect(() => queryRendered(Item, {details: {count: 2}})).toThrow(
          /Expected at most 1 rendered Item matching \{ details: \{ count: 2 \} \}, found 2\./,
        );
      });
    });

    describe('getAllRendered', () => {
      /** get-all requires at least one match. */
      it('throws for no match', () => {
        expect(() => getAllRendered(Item, {label: 'zzz'})).toThrow(
          /Expected at least 1 rendered Item matching \{ label: 'zzz' \}, found 0\./,
        );
      });
    });

    describe('queryAllRendered', () => {
      /** query-all is the permissive form and returns an empty array for no match. */
      it('returns an empty array for no match', () => {
        expect(queryAllRendered(Item, {label: 'zzz'})).toEqual([]);
      });
    });
  });

  /** Queries are how a test checks that a child is absent, so a wrong comparison would pass for free. */
  describe('comparing like the matchers', () => {
    /** Elements written twice differ only in React's bookkeeping. */
    it('matches JSX props', () => {
      render(<BoldPanel />);

      expect(queryRendered(Panel, {children: <b>hi</b>})).not.toBeNull();
      expect(queryRendered(Panel, {children: <b>bye</b>})).toBeNull();
    });

    /** Vitest's plain equality sees no fields on these, so any two would match. */
    it.each([
      ['a Map', new Map([['a', 1]]), new Map([['a', 1]]), new Map([['a', 2]])],
      ['a Set', new Set([1]), new Set([1]), new Set([2])],
      ['a class instance', new Date(0), new Date(0), {}],
    ])('tells %s from a different one', (_, details, same, different) => {
      render(<Detail label="a" details={details} />);

      expect(queryRendered(Detail, {details: same})).not.toBeNull();
      expect(queryRendered(Detail, {details: different})).toBeNull();
    });
  });

  /** The matchers take objectContaining around all the props, so a test may well pass it here too. */
  it('accepts objectContaining around the props', () => {
    render(<Item label="a" />);

    expect(queryRendered(Item, expect.objectContaining({label: 'a'}))).not.toBeNull();
    expect(queryRendered(Item, expect.objectContaining({label: 'b'}))).toBeNull();
  });

  describe('error messages', () => {
    /** A wrong import leaves a component undefined, and the error must still show the props. */
    it('prints JSX of an undefined component', () => {
      const Missing = undefined as unknown as typeof Greeting;
      render(<Detail label="a" details={<Missing name="Ann" />} />);

      expect(() => getRendered(Detail, {label: 'z'})).toThrow(
        "{ label: 'a', details: <undefined { name: 'Ann' } /> }",
      );
    });

    /** With nothing on the page there are no props to list, so the message says that instead. */
    it('says that no instance is rendered', () => {
      expect(() => getRendered(Item)).toThrow(/found 0\. No Item is rendered\.$/);
    });

    /** React elements hold the whole component tree, which would bury the props. */
    it('prints JSX the way it is written', () => {
      render(
        <Panel title="t">
          <b key="x" title="bold">
            hi
          </b>
          <Greeting name="Ann" />
          <>text</>
        </Panel>,
      );

      expect(() => getRendered(Panel, {title: 'z'})).toThrow(
        "{ title: 't', children: [ <b key=\"x\" { title: 'bold', children: 'hi' } />, <Greeting { name: 'Ann' } />, <react.fragment { children: 'text' } /> ] }",
      );
    });

    /** Props may refer to themselves, and the error must still say what was wrong. */
    it('prints props that contain a cycle', () => {
      const details: Record<string, unknown> = {};
      details.self = details;
      render(<Detail label="a" details={details} />);

      expect(() => getRendered(Detail, {label: 'z'})).toThrow(
        "found 0. Rendered Detail instances:\n  { label: 'a', details: { self: [Circular] } }",
      );
    });
  });

  describe('a component that is not stubbed', () => {
    /** Without this, forgetting mockChildren would make a check that a child is absent pass for free. */
    it.each([
      ['getRendered', getRendered],
      ['queryRendered', queryRendered],
      ['getAllRendered', getAllRendered],
      ['queryAllRendered', queryAllRendered],
    ])('makes %s suggest mockChildren', (_, query) => {
      expect(() => query(Greeting, {name: 'a'})).toThrow(
        'Greeting is not stubbed. Did you call mockChildren(Greeting)?',
      );
    });
  });

  describe('components sharing a name', () => {
    /** Two different components named Item share a test id but must not be confused. */
    it('tells them apart', () => {
      render(
        <>
          <Item label="first" />
          <OtherItem label="second" />
        </>,
      );

      expect(getRendered(Item).props.label).toBe('first');
      expect(getRendered(OtherItem).props.label).toBe('second');
    });
  });

  describe('types', () => {
    /** Proves a query result carries its component's props type, so assertions on props are type-checked. */
    it('infers the props type from the component', () => {
      render(<Item label="a" />);

      expectTypeOf(getRendered(Item).props).toEqualTypeOf<{
        label: string;
        onSelect?: () => void;
        details?: {count: number};
      }>();
    });

    /** Only stubs record props, so reading them off any other element must not compile. */
    it('rejects reading props off an ordinary element', () => {
      // @ts-expect-error an ordinary element has no props
      expect(document.createElement('div').props).toBeUndefined();
    });
  });
});

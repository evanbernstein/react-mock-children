import {render} from '@testing-library/react';
import {Item} from './__fixtures__/Item';
import {Item as OtherItem} from './__fixtures__/OtherItem';
import {Panel} from './__fixtures__/Panel';
import {getAllRendered, getRendered, mockChildren, queryAllRendered, queryRendered} from './index';

vi.mock('./__fixtures__/Item');
vi.mock('./__fixtures__/OtherItem');
vi.mock('./__fixtures__/Panel');

mockChildren(Item, OtherItem);

/** Renders three Items whose props differ in a way the partial-matching tests can select on. */
function renderThree() {
  render(
    <>
      <Item label="a" details={{count: 1}} onSelect={() => {}} />
      <Item label="b" details={{count: 2}} />
      <Item label="c" details={{count: 2}} />
    </>,
  );
}

describe('queries', () => {
  describe('with three items rendered', () => {
    beforeEach(renderThree);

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

  describe('missing-stub hint', () => {
    /** When nothing rendered and a stub exists, the hint would mislead, so it is absent. */
    it('says no instance is rendered without the hint for a stubbed component', () => {
      expect(() => getRendered(Item)).toThrow(/found 0\. No Item is rendered\.$/);
    });

    /** When the component has no stub, the likely cause is a forgotten mockChildren call. */
    it('suggests mockChildren for a component without a stub', () => {
      expect(() => getRendered(Panel)).toThrow(
        /found 0\. No Panel is rendered\. Did you call mockChildren\(Panel\)\?/,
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

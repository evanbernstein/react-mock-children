import {type ReactNode, forwardRef, memo} from 'react';
import {typeOnly} from './__fixtures__/typeOnly';

/** Stands for a child with a required and an optional prop. */
function Card(_: {title: string; count?: number}): ReactNode {
  return null;
}

/** Stands for a child that takes no props. */
function Divider() {
  return null;
}

/** Stands for a child whose props are all optional. */
function Badge(_: {tone?: 'good' | 'bad'}) {
  return null;
}

/** Stands for a child whose props depend on a discriminant. */
function Field(_: {kind: 'text'; value: string} | {kind: 'number'; value: number}) {
  return null;
}

/** Stands for the usual child, one that returns JSX. */
function Heading(_: {text: string}) {
  return <hr />;
}

/** Stands for an async child. */
async function Feed(_: {page: number}) {
  return <ul />;
}

const MemoCard = memo(Card);
const RefCard = forwardRef<HTMLDivElement, {title: string}>(function RefCard() {
  return null;
});

/** Props are typed from the component, so a stale expectation breaks the build rather than the run. */
describe('matcher prop types', () => {
  /** Mistyped expectations are caught before the test runs. */
  it('rejects wrong, extra and missing props', () => {
    typeOnly(() => {
      expect(Card).toBeRenderedWith({title: 'a', count: expect.any(Number)});
      expect(Card).toBeRenderedWithEach([{title: expect.any(String)}]);
      expect(Card, 'a message').toBeRenderedWith({title: 'a'});
      expect(Card).not.toBeRendered();
      // @ts-expect-error title is a string
      expect(Card).toBeRenderedWith({title: 1});
      // @ts-expect-error extra is not a prop
      expect(Card).toBeRenderedWith({title: 'a', extra: 1});
      // @ts-expect-error title is required
      expect(Card).toBeRenderedWith({});
      // @ts-expect-error title is required in every entry
      expect(Card).toBeRenderedWithEach([{title: 'a'}, {}]);
      // @ts-expect-error title is a string under .not too
      expect(Card).not.toBeRenderedWith({title: 1});
    });
  });

  /** JSX is the common return type, and an async component is still a component. */
  it('types components that return JSX or a promise of it', () => {
    typeOnly(() => {
      expect(Heading).toBeRenderedWith({text: 'a'});
      expect(Feed).toBeRenderedWith({page: 1});
      // @ts-expect-error text is a string
      expect(Heading).toBeRenderedWith({text: 1});
      // @ts-expect-error page is a number
      expect(Feed).toBeRenderedWith({page: 'one'});
    });
  });

  /** Wrapped children are as strictly typed as plain ones. */
  it('types memo and forwardRef components', () => {
    typeOnly(() => {
      expect(MemoCard).toBeRenderedWith({title: 'a'});
      expect(RefCard).toBeRenderedWith({title: 'a'});
      // @ts-expect-error title is a string
      expect(MemoCard).toBeRenderedWith({title: 1});
      // @ts-expect-error title is a string
      expect(RefCard).toBeRenderedWith({title: 1});
    });
  });

  /** A child without props can only be expected to receive none. */
  it('types a component with no props', () => {
    typeOnly(() => {
      expect(Divider).toBeRenderedWith({});
      expect(Divider).toBeRendered();
      // @ts-expect-error Divider takes no props
      expect(Divider).toBeRenderedWith({extra: 1});
    });
  });

  /** Optional and union props keep their own rules. */
  it('types optional and union props', () => {
    typeOnly(() => {
      expect(Badge).toBeRenderedWith({});
      expect(Badge).toBeRenderedWith({tone: 'good'});
      // @ts-expect-error not one of the tones
      expect(Badge).toBeRenderedWith({tone: 'meh'});
      expect(Field).toBeRenderedWith({kind: 'number', value: 1});
      // @ts-expect-error no member of the union has a boolean value
      expect(Field).toBeRenderedWith({kind: 'text', value: true});
    });
  });

  /** Adding component matchers must not get in the way of ordinary assertions on functions. */
  it('leaves other assertions usable', () => {
    const spy = vi.fn();
    spy(1);
    expect(spy).toHaveBeenCalledWith(1);
    expectTypeOf(expect(spy)).not.toHaveProperty('toBeRendered');
    expect(() => {
      throw new Error('boom');
    }).toThrow('boom');
    expectTypeOf(expect((value: string) => value)).not.toHaveProperty('toBeRendered');
    expectTypeOf(expect((value: number) => String(value))).not.toHaveProperty('toBeRendered');
    expectTypeOf(expect(1)).not.toHaveProperty('toBeRendered');
  });
});

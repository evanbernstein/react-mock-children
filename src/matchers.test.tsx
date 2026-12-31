import {render} from '@testing-library/react';
import {Detail} from './__fixtures__/Detail';
import {Greeting} from './__fixtures__/Greeting';
import {Item} from './__fixtures__/Item';
import {Panel} from './__fixtures__/Panel';
import {MemoItem} from './__fixtures__/Wrapped';
import {mockChildren} from './index';

vi.mock('./__fixtures__/Detail');
vi.mock('./__fixtures__/Item');
vi.mock('./__fixtures__/Panel');
vi.mock('./__fixtures__/Wrapped');

mockChildren(Detail, Item, Panel, MemoItem);

/** A value object, to tell a class instance apart from a plain object with the same fields. */
class Details {
  count = 1;
}

describe('toBeRenderedWith', () => {
  /** The everyday assertion: the one child got exactly these props. */
  it('passes for equal props', () => {
    render(<Item label="a" details={{count: 1}} />);

    expect(Item).toBeRenderedWith({label: 'a', details: {count: 1}});
  });

  /** A failure has to show which prop differs, so both sides reach Vitest's diff. */
  it('fails with the received and expected props for the diff', () => {
    render(<Item label="a" />);

    expect(() => expect(Item).toBeRenderedWith({label: 'b'})).toThrow(
      expect.objectContaining({actual: {label: 'a'}, expected: {label: 'b'}}),
    );
    expect(() => expect(Item).toBeRenderedWith({label: 'b'})).toThrow(
      'Expected the props of Item to equal the expected props.',
    );
  });

  /** A component cannot tell the two apart in practice, so a test should not depend on which one the parent wrote. */
  it.each([
    ['a prop', {onSelect: undefined}, {}],
    ['a nested key', {details: {count: 1, note: undefined}}, {details: {count: 1}}],
    ['a key in a list', {details: [{id: 1, note: undefined}]}, {details: [{id: 1}]}],
    ['a prop of JSX', {details: <b title={undefined}>hi</b>}, {details: <b>hi</b>}],
  ])('treats %s set to undefined as missing, on either side', (_, explicit, missing) => {
    const {rerender} = render(<Detail label="a" {...explicit} />);
    expect(Detail).toBeRenderedWith({label: 'a', ...missing});

    rerender(<Detail label="a" {...missing} />);
    expect(Detail).toBeRenderedWith({label: 'a', ...explicit});
  });

  /** Only a missing value is forgiven: a real one on either side is still a difference. */
  it.each([
    ['a value where undefined is expected', {details: 11}, {details: undefined}],
    ['undefined where a value is expected', {details: undefined}, {details: 11}],
    ['a value where nothing is expected', {details: 11}, {}],
    ['null where nothing is expected', {details: null}, {}],
    ['a longer list', {details: [1, undefined]}, {details: [1]}],
  ])('fails for %s', (_, received, expected) => {
    render(<Detail label="a" {...received} />);

    expect(() => expect(Detail).toBeRenderedWith({label: 'a', ...expected})).toThrow(
      /to equal the expected props/,
    );
  });

  /** Props may refer to themselves, and a failure must still end in a diff. */
  it('fails normally for props that contain a cycle', () => {
    const cyclic = (): Record<string, unknown> => {
      const node: Record<string, unknown> = {};
      node.self = node;
      return node;
    };
    render(<Detail label="a" details={cyclic()} />);

    expect(() => expect(Detail).toBeRenderedWith({label: 'b', details: cyclic()})).toThrow(
      /to equal the expected props/,
    );
  });

  /** objectContaining is how a test checks less, so its failure shows only the props the test named. */
  it('shows only the named props when objectContaining fails', () => {
    render(<Detail label="a" details={{approver: 'Ann', board: 'large'}} />);

    expect(() =>
      expect(Detail).toBeRenderedWith(
        expect.objectContaining({details: expect.objectContaining({approver: 'Bob'})}),
      ),
    ).toThrow(
      expect.objectContaining({
        actual: {details: {approver: 'Ann'}},
        expected: {details: {approver: 'Bob'}},
      }),
    );
  });

  /** A look-alike object must not pass for the class the component was given. */
  it('tells a class instance from a plain object', () => {
    render(<Item label="a" details={new Details()} />);

    expect(Item).toBeRenderedWith({label: 'a', details: new Details()});
    expect(() => expect(Item).toBeRenderedWith({label: 'a', details: {count: 1}})).toThrow(
      /to equal the expected props/,
    );
  });

  /** Object.groupBy and named regular expression groups return objects without a prototype, which look like any other. */
  it('passes for an object without a prototype that has the same fields', () => {
    render(<Detail label="a" details={Object.assign(Object.create(null), {count: 1})} />);

    expect(Detail).toBeRenderedWith({label: 'a', details: {count: 1}});
  });

  /** Elements written twice differ only in React's bookkeeping, which a test cannot reproduce. */
  it('passes for identical JSX', () => {
    render(
      <Panel title="t">
        <b key="x">hi</b>
      </Panel>,
    );

    expect(Panel).toBeRenderedWith({title: 't', children: <b key="x">hi</b>});
  });

  /** Ignoring bookkeeping must not ignore what the element is. */
  it.each([
    ['text', <b key="x">bye</b>],
    ['tag', <i key="x">hi</i>],
    ['key', <b key="y">hi</b>],
    [
      'an extra prop',
      <b key="x" title="t">
        hi
      </b>,
    ],
  ])('fails for JSX with a different %s', (_, children) => {
    render(
      <Panel title="t">
        <b key="x">hi</b>
      </Panel>,
    );

    expect(() => expect(Panel).toBeRenderedWith({title: 't', children})).toThrow(
      /to equal the expected props/,
    );
  });

  /** Callbacks and generated values are matched by shape. */
  it('accepts asymmetric matchers as prop values', () => {
    render(<Item label="abc" onSelect={() => {}} details={{count: 2}} />);

    expect(Item).toBeRenderedWith({
      label: expect.stringContaining('b'),
      onSelect: expect.any(Function),
      details: expect.objectContaining({count: 2}),
    });
    expect(() =>
      expect(Item).toBeRenderedWith({label: 'abc', onSelect: expect.any(String)}),
    ).toThrow(/to equal the expected props/);
  });

  /** A matcher has to work however deep it sits, including inside an element. */
  it('accepts asymmetric matchers inside JSX props', () => {
    render(
      <Panel title="t">
        <b title="generated-1">hi</b>
      </Panel>,
    );

    expect(Panel).toBeRenderedWith({
      title: 't',
      children: <b title={expect.stringContaining('generated')}>hi</b>,
    });
  });

  /** With the wrong number of instances there is nothing to diff, so the count is the failure. */
  it('reports the count when no instance or several are rendered', () => {
    expect(() => expect(Item).toBeRenderedWith({label: 'a'})).toThrow(
      'Expected 1 rendered Item, found 0.',
    );
    render(
      <>
        <Item label="a" />
        <Item label="b" />
      </>,
    );
    expect(() => expect(Item).toBeRenderedWith({label: 'a'})).toThrow(
      'Expected 1 rendered Item, found 2.',
    );
  });

  /** Memo children are common, so matchers must reach them. */
  it('works for a memo component', () => {
    render(<MemoItem label="a" />);

    expect(MemoItem).toBeRenderedWith({label: 'a'});
  });
});

describe('toBeRenderedWithEach', () => {
  beforeEach(() => {
    render(
      <>
        <Item label="a" />
        <Item label="b" />
      </>,
    );
  });

  /** Lists are asserted in one line, in the order the user sees them. */
  it('passes for every instance in DOM order', () => {
    expect(Item).toBeRenderedWithEach([{label: 'a'}, {label: 'b'}]);
  });

  /** The list form compares each instance the way the single form does. */
  it('treats a prop set to undefined as missing', () => {
    expect(Item).toBeRenderedWithEach([{label: 'a', onSelect: undefined}, {label: 'b'}]);
  });

  /** A wrong order or a wrong length is a bug in the parent. */
  it.each([
    ['order', [{label: 'b'}, {label: 'a'}]],
    ['a missing instance', [{label: 'a'}]],
    ['an extra instance', [{label: 'a'}, {label: 'b'}, {label: 'c'}]],
  ])('fails with both lists for %s', (_, expected) => {
    expect(() => expect(Item).toBeRenderedWithEach(expected)).toThrow(
      expect.objectContaining({actual: [{label: 'a'}, {label: 'b'}], expected}),
    );
  });
});

describe('toBeRendered', () => {
  /** Presence and absence of a child are the simplest things to assert. */
  it('passes for any number of instances, and its negation for none', () => {
    expect(Item).not.toBeRendered();
    render(
      <>
        <Item label="a" />
        <Item label="b" />
      </>,
    );
    expect(Item).toBeRendered();
  });

  /** A failure says what was found instead. */
  it('fails in both directions, saying what is rendered', () => {
    expect(() => expect(Item).toBeRendered()).toThrow(
      'Expected at least 1 rendered Item, found 0. No Item is rendered.',
    );
    render(<Item label="a" />);
    expect(() => expect(Item).not.toBeRendered()).toThrow(
      "Expected no rendered Item, found 1. Rendered Item instances:\n  { label: 'a' }",
    );
  });
});

describe('a component that is not stubbed', () => {
  /** Without this, forgetting mockChildren would make an absence assertion pass for free. */
  it.each([
    ['toBeRendered', () => expect(Greeting).toBeRendered()],
    ['not.toBeRendered', () => expect(Greeting).not.toBeRendered()],
    ['toBeRenderedWith', () => expect(Greeting).toBeRenderedWith({name: 'a'})],
    ['not.toBeRenderedWith', () => expect(Greeting).not.toBeRenderedWith({name: 'a'})],
    ['toBeRenderedWithEach', () => expect(Greeting).toBeRenderedWithEach([])],
  ])('makes %s suggest mockChildren', (_, assertion) => {
    expect(assertion).toThrow(/Greeting is not stubbed\. Did you call mockChildren\(Greeting\)\?/);
  });
});

describe('ambiguous negations', () => {
  /** "Not rendered with" could mean several things, so the test is asked to say which. */
  it.each([
    ['toBeRenderedWith', () => expect(Item).not.toBeRenderedWith({label: 'a'})],
    ['toBeRenderedWithEach', () => expect(Item).not.toBeRenderedWithEach([])],
  ])('rejects not.%s and names the alternatives', (name, assertion) => {
    expect(assertion).toThrow(
      `.not.${name} is ambiguous. Use .not.toBeRendered() or queryRendered(Item, partialProps).`,
    );
  });
});

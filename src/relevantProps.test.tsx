import {relevantProps} from './relevantProps.ts';

describe('relevantProps', () => {
  /** Undefined and missing count as equal, so showing one against the other would point at a non-problem. */
  it('leaves out an undefined whose key is missing on the other side, at every depth', () => {
    expect(
      relevantProps(
        {label: 'a', note: undefined, details: {list: [{id: 1, note: undefined}]}},
        {label: 'b', details: {list: [{id: 1}], color: undefined}},
      ),
    ).toStrictEqual({
      actual: {label: 'a', details: {list: [{id: 1}]}},
      expected: {label: 'b', details: {list: [{id: 1}]}},
    });
  });

  /** An undefined that meets a value is the difference itself. */
  it('keeps an undefined whose key is on the other side', () => {
    const props = {actual: {id: 11, note: undefined}, expected: {id: undefined, note: 'x'}};

    expect(relevantProps(props.actual, props.expected)).toStrictEqual(props);
  });

  /** objectContaining is how a test checks less, so the other props would only hide the difference. */
  it('keeps only the props that objectContaining names, at every depth', () => {
    expect(
      relevantProps(
        {label: 'a', details: {approver: 'Ann', board: 'large'}},
        expect.objectContaining({details: expect.objectContaining({approver: 'Bob'})}),
      ),
    ).toStrictEqual({
      actual: {details: {approver: 'Ann'}},
      expected: {details: {approver: 'Bob'}},
    });
  });

  /** A named prop the child never got must not look as if it arrived as undefined. */
  it('does not invent a prop that objectContaining names but the child did not get', () => {
    expect(relevantProps({label: 'a'}, expect.objectContaining({details: 1}))).toStrictEqual({
      actual: {},
      expected: {details: 1},
    });
  });

  /** objectContaining tells undefined from missing, so there it can be the very reason for the failure. */
  it('keeps an undefined that objectContaining names but the child did not get', () => {
    expect({label: 'a'}).not.toEqual(expect.objectContaining({note: undefined}));

    expect(relevantProps({label: 'a'}, expect.objectContaining({note: undefined}))).toStrictEqual({
      actual: {},
      expected: {note: undefined},
    });
  });

  /** Symbol keys are compared too, so a diff without them would show two equal sides. */
  it('keeps symbol keys, at every depth', () => {
    const key = Symbol('key');

    expect(
      relevantProps({details: {[key]: 1}}, expect.objectContaining({details: {[key]: 2}})),
    ).toStrictEqual({actual: {details: {[key]: 1}}, expected: {details: {[key]: 2}}});
  });

  /** Other matchers, JSX and class instances have their own printed form, which a copy would lose. */
  it.each([
    ['another matcher', {a: 1}, expect.any(String)],
    ['a negated objectContaining', {a: 1}, expect.not.objectContaining({a: 1})],
    ['objectContaining against a non-object', 'text', expect.objectContaining({a: 1})],
    ['JSX', <b key="x">hi</b>, <b key="y">hi</b>],
    ['a class instance', new Date(0), new Date(1)],
  ])('returns %s as it is', (_, actual, expected) => {
    const relevant = relevantProps(actual, expected);

    expect(relevant.actual).toBe(actual);
    expect(relevant.expected).toBe(expected);
  });
});

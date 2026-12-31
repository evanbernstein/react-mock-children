import {render, screen} from '@testing-library/react';
import {Picker} from './__fixtures__/Picker';
import {PickerHost} from './__fixtures__/PickerHost';
import {typeOnly} from './__fixtures__/typeOnly';
import {mockChildren, triggerCallback} from './index';

vi.mock('./__fixtures__/Picker');

mockChildren(Picker);

describe('triggerCallback', () => {
  /** A test drives the parent through its child's callback and reads the answer and the screen at once. */
  it('calls the prop with the arguments, returns its result and applies the update', () => {
    render(<PickerHost />);

    expect(triggerCallback(Picker, 'onPick', 2, 'two')).toBe('took 2');

    expect(screen.getByRole('status').textContent).toBe('picked 2 two');
  });

  /** Updates made after an await must be covered too, or React warns and the screen lags. */
  it('waits for an async callback inside act', async () => {
    const error = vi.spyOn(console, 'error');
    render(<PickerHost />);

    await expect(triggerCallback(Picker, 'onSave', 'abc')).resolves.toBe(3);

    expect(screen.getByRole('status').textContent).toBe('saved abc');
    expect(error).not.toHaveBeenCalled();
  });

  /** A failure in the parent's callback belongs to the test that triggered it. */
  it('passes on a rejection', async () => {
    render(<Picker title="t" onPick={String} onSave={() => Promise.reject(new Error('nope'))} />);

    await expect(triggerCallback(Picker, 'onSave', 'a')).rejects.toThrow('nope');
  });

  /** A callback the parent did not pass is a finding, so the error shows what it did pass. */
  it('throws for a prop that is not there', () => {
    render(<Picker title="t" onPick={String} />);

    expect(() => triggerCallback(Picker, 'onClose')).toThrow(
      /^triggerCallback: Picker has no function prop 'onClose'\. Rendered Picker instances:\n {2}\{ title: 't', onPick: \[Function/,
    );
  });

  /** Calling an arbitrary instance would hide which one the test meant. */
  it('throws for several instances', () => {
    render(
      <>
        <Picker title="a" onPick={String} />
        <Picker title="b" onPick={String} />
      </>,
    );

    expect(() => triggerCallback(Picker, 'onPick', 1)).toThrow(
      'Expected 1 rendered Picker, found 2.',
    );
  });

  /** Names, arguments and results come from the component, so a changed signature breaks the build. */
  it('is typed from the component', () => {
    typeOnly(() => {
      expectTypeOf(triggerCallback(Picker, 'onPick', 1)).toEqualTypeOf<string>();
      expectTypeOf(triggerCallback(Picker, 'onSave', 'a')).toEqualTypeOf<Promise<number>>();
      expectTypeOf(triggerCallback(Picker, 'onClose')).toEqualTypeOf<void>();
      // @ts-expect-error title is not a function
      triggerCallback(Picker, 'title');
      // @ts-expect-error onMissing is not a prop
      triggerCallback(Picker, 'onMissing');
      // @ts-expect-error value is a number
      triggerCallback(Picker, 'onPick', 'one');
      // @ts-expect-error value is required
      triggerCallback(Picker, 'onPick');
      // @ts-expect-error onClose takes no arguments
      triggerCallback(Picker, 'onClose', 1);
    });
  });
});

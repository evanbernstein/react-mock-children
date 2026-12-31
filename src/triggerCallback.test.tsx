import {render, screen, waitFor} from '@testing-library/react';
import {Suspense, startTransition, use, useEffect, useState} from 'react';
import {OtherPicker, Picker} from './__fixtures__/Picker';
import {PickerHost} from './__fixtures__/PickerHost';
import {typeOnly} from './__fixtures__/typeOnly';
import {mockChildren, triggerCallback} from './index';

vi.mock('./__fixtures__/Picker');

mockChildren(Picker, OtherPicker);

/** Parent whose effect keeps changing the state that an async callback set. */
function CountingSaver() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step > 0 && step < 3) setStep(step + 1);
  }, [step]);
  const save = async () => {
    await Promise.resolve();
    setStep(1);
    return 1;
  };
  return (
    <>
      <output>{step}</output>
      <Picker title="t" onPick={String} onSave={save} />
    </>
  );
}

/** Takes long enough to render that React splits a list of these over several tasks. */
function SlowRow() {
  const end = performance.now() + 4;
  while (performance.now() < end);
  return null;
}

/** Parent that shows a slow list in a transition once its child has saved. */
function SlowSaver() {
  const [saved, setSaved] = useState(false);
  const save = async () => {
    await Promise.resolve();
    startTransition(() => setSaved(true));
    return 1;
  };
  return (
    <>
      <output>{saved ? 'saved' : 'unsaved'}</output>
      {saved && Array.from({length: 30}, (_, index) => <SlowRow key={index} />)}
      <Picker title="t" onPick={String} onSave={save} />
    </>
  );
}

/** Shows a result that React has to wait for. */
function Result({promise}: {promise: Promise<string>}) {
  return <output>{use(promise)}</output>;
}

/** Parent that loads something once its child has saved. */
function LoadingSaver() {
  const [promise, setPromise] = useState<Promise<string>>();
  const save = async () => {
    await Promise.resolve();
    setPromise(Promise.resolve('loaded'));
    return 1;
  };
  return (
    <>
      <Suspense fallback={<output>loading</output>}>
        {promise && <Result promise={promise} />}
      </Suspense>
      <Picker title="t" onPick={String} onSave={save} />
    </>
  );
}

/** Parent that cannot render what its child saved. */
function CrashingSaver() {
  const [saved, setSaved] = useState(false);
  if (saved) throw new Error('render crash');
  const save = async () => {
    await Promise.resolve();
    setSaved(true);
    return 1;
  };
  return <Picker title="t" onPick={String} onSave={save} />;
}

/** Two parents in one, each showing what its own child saved as soon as the given work is done. */
function TwoSavers({first, second}: {first: Promise<number>; second: Promise<number>}) {
  const [saved, setSaved] = useState('');
  const saveAfter = (work: Promise<number>, name: string) => async () => {
    const result = await work;
    setSaved((current) => current + name);
    return result;
  };
  return (
    <>
      <output>{saved}</output>
      <Picker title="t" onPick={String} onSave={saveAfter(first, 'first ')} />
      <OtherPicker title="t" onPick={String} onSave={saveAfter(second, 'second')} />
    </>
  );
}

describe('triggerCallback', () => {
  /** A test drives the parent through its child's callback and reads the answer and the screen at once. */
  it('calls the prop with the arguments, returns its result and applies the update', () => {
    render(<PickerHost />);

    expect(triggerCallback(Picker, 'onPick', 2, 'two')).toBe('took 2');

    expect(screen.getByRole('status').textContent).toBe('picked 2 two');
  });

  /** Updates made after an await must be covered too, or React warns and the screen lags. */
  it('waits for an async callback and its update without a warning', async () => {
    const error = vi.spyOn(console, 'error');
    render(<PickerHost />);

    await expect(triggerCallback(Picker, 'onSave', 'abc')).resolves.toBe(3);

    expect(screen.getByRole('status').textContent).toBe('saved abc');
    expect(error).not.toHaveBeenCalled();
  });

  /** Tests often hold a save open to look at the "Saving..." state, and the page must keep up meanwhile. */
  it('keeps applying updates while an async callback is unfinished', () => {
    const {rerender} = render(
      <Picker title="t" onPick={String} onSave={() => new Promise(() => {})} />,
    );
    triggerCallback(Picker, 'onSave', 'a');

    rerender(<PickerHost />);
    triggerCallback(Picker, 'onPick', 2);

    expect(screen.getByRole('status').textContent).toBe('picked 2 none');
  });

  /** Effects can change state again after the callback's own update, and the test needs the end result. */
  it('waits for updates that effects make after an async callback', async () => {
    render(<CountingSaver />);

    await triggerCallback(Picker, 'onSave', 'a');

    expect(screen.getByRole('status').textContent).toBe('3');
  });

  /** React spreads a slow transition over many tasks, and the test needs its end. */
  it('waits for a slow transition after an async callback', async () => {
    render(<SlowSaver />);

    await triggerCallback(Picker, 'onSave', 'a');

    expect(screen.getByRole('status').textContent).toBe('saved');
  });

  /** React shows a fallback for a while even when the content is ready, which a test should not have to sit out. */
  it('waits for content that an async callback starts loading', async () => {
    render(<LoadingSaver />);

    await triggerCallback(Picker, 'onSave', 'a');

    expect(screen.getByRole('status').textContent).toBe('loaded');
  });

  /** The second callback finishes while React still works on the first one's update. */
  it('waits for the update of a callback that finishes right after another', async () => {
    const first = Promise.withResolvers<number>();
    const second = Promise.withResolvers<number>();
    render(<TwoSavers first={first.promise} second={second.promise} />);
    triggerCallback(Picker, 'onSave', 'a');
    const secondSaved = triggerCallback(OtherPicker, 'onSave', 'a');

    first.resolve(1);
    for (let microtask = 0; microtask < 5; microtask++) await null;
    second.resolve(2);
    await secondSaved;

    expect(screen.getByRole('status').textContent).toBe('first second');
  });

  /** A crash that the callback causes belongs to the test that awaits it, not to the whole run. */
  it('passes on a render error caused by an async callback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<CrashingSaver />);

    await expect(triggerCallback(Picker, 'onSave', 'a')).rejects.toThrow('render crash');
  });

  /** Fake timers stop every timer, so waiting for the callback must not depend on one. */
  it('waits for an async callback under fake timers', async () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    render(<PickerHost />);

    await triggerCallback(Picker, 'onSave', 'abc');

    expect(screen.getByRole('status').textContent).toBe('saved abc');
  });

  /** React's warning about updates outside act finds real mistakes, so one test must not turn it off for the next. */
  describe.each([
    [
      'a callback that never finished',
      () => new Promise<number>(() => {}),
      () => void triggerCallback(Picker, 'onSave', 'a'),
    ],
    // waitFor turns the warning off as well, and puts back what it found.
    [
      'a callback that finished during waitFor',
      async () => 1,
      () => {
        triggerCallback(Picker, 'onSave', 'a');
        return waitFor(() => {});
      },
    ],
    [
      'a callback that waitFor called',
      async () => 1,
      () => waitFor(() => triggerCallback(Picker, 'onSave', 'a')),
    ],
  ])('after %s', (_, save, trigger) => {
    beforeAll(async () => {
      render(<Picker title="t" onPick={String} onSave={save} />);
      await trigger();
    });

    it('still has React warn about updates outside act', () => {
      expect(globalThis).toHaveProperty('IS_REACT_ACT_ENVIRONMENT', true);
    });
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

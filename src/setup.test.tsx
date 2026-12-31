import {screen} from '@testing-library/react';
import type {ReactNode} from 'react';
import {setup} from './index';

/** Shows that render options reach the render. */
function Frame({children}: {children: ReactNode}) {
  return <main>{children}</main>;
}

describe('setup', () => {
  /** One synchronous call gives a test both the user and the screen it acts on. */
  it('returns a user and the render result', async () => {
    const clicked = vi.fn();

    const {user, container} = setup(
      <button type="button" onClick={clicked}>
        go
      </button>,
    );
    await user.click(screen.getByRole('button'));

    expect(container.textContent).toBe('go');
    expect(clicked).toHaveBeenCalled();
  });

  /** Providers are passed the same way as to Testing Library's render. */
  it('passes the render options on', () => {
    setup(<p>inside</p>, {wrapper: Frame});

    expect(screen.getByRole('main').textContent).toBe('inside');
  });
});

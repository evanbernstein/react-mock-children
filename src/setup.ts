import {type RenderOptions, render} from '@testing-library/react';
import {userEvent} from '@testing-library/user-event';
import type {ReactNode} from 'react';

/** Renders with a user ready to act, so a test needs one line to get both. */
export function setup(ui: ReactNode, options?: RenderOptions) {
  // user-event asks to be set up before anything is rendered.
  const user = userEvent.setup();
  return {user, ...render(ui, options)};
}

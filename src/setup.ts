import {type RenderOptions, type RenderResult, render} from '@testing-library/react';
import {type UserEvent, userEvent} from '@testing-library/user-event';
import type {ReactNode} from 'react';

/** Everything render returns, plus the user. Named so the published types refer only to this package's own peers. */
type SetupResult = RenderResult & {user: UserEvent};

/** Renders with a user ready to act, so a test needs one line to get both. */
export function setup(ui: ReactNode, options?: RenderOptions): SetupResult {
  // user-event asks to be set up before anything is rendered.
  const user = userEvent.setup();
  return {user, ...render(ui, options)};
}

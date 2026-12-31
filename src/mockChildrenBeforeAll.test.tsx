import {render} from '@testing-library/react';
import {Item} from './__fixtures__/Item';
import {getRendered, mockChildren} from './index';

vi.mock('./__fixtures__/Item');

mockChildren(Item);

/**
 * Kept in its own file so the beforeAll below is the first hook to run: in a shared file an earlier
 * test would already have left a stub installed, hiding a missing install at call time.
 */
describe('rendering before any test runs', () => {
  beforeAll(() => {
    render(<Item label="early" />);
  });

  /** beforeAll runs before the per-test reinstall, so the stub must be installed when mockChildren is called; the rendered instance then stays queryable. */
  it('records an instance rendered in beforeAll', () => {
    expect(getRendered(Item).props.label).toBe('early');
  });
});

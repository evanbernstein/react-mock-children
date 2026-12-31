import {render, screen} from '@testing-library/react';
import {mockChildren} from 'react-mock-children';
import {Greeting} from './__fixtures__/Greeting';
import {Item} from './__fixtures__/Item';
import {Labeled} from './__fixtures__/Labeled';
import {Panel as SidePanel} from './__fixtures__/Panel';
import * as wrapped from './__fixtures__/Wrapped';

vi.mock('./__fixtures__/Labeled', () => ({Labeled: vi.fn(), fromFactory: true}));
mockChildren(Item, SidePanel, wrapped.MemoItem, Labeled);

/** This file runs through the plugin in vitest.config.ts, so its mocks are the ones the plugin adds. */
describe('mockChildrenPlugin', () => {
  /**
   * The point of the plugin: a component needs no vi.mock of its own. The real Item next to the
   * mocked one shows that its label would be on the page without the mock.
   */
  it('replaces the real component with a mock', async () => {
    const real = await vi.importActual<typeof import('./__fixtures__/Item')>('./__fixtures__/Item');
    render(
      <>
        <real.Item label="real" />
        <Item label="mocked" />
      </>,
    );
    expect(Item).toBeRenderedWith({label: 'mocked'});
    expect(screen.queryByText('real')).not.toBeNull();
    expect(screen.queryByText('mocked')).toBeNull();
  });

  /** The mock has to follow the import, whatever the test calls the component. */
  it('mocks a renamed import', () => {
    render(<SidePanel title="Files" />);
    expect(SidePanel).toBeRendered();
  });

  /** A component can also be reached through its module's namespace. */
  it('mocks a component from a namespace import', () => {
    render(<wrapped.MemoItem label="b" />);
    expect(wrapped.MemoItem).toBeRenderedWith({label: 'b'});
  });

  /** Mocking more than the test names would hide real components from it. */
  it('leaves other imports real', () => {
    expect(vi.isMockFunction(Greeting)).toBe(false);
  });

  /** A test that needs its own factory must keep it. */
  it('keeps a vi.mock written in the test', async () => {
    expect(await import('./__fixtures__/Labeled')).toHaveProperty('fromFactory', true);
  });
});

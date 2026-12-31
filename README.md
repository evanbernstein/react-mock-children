# react-mock-children

[![npm version](https://img.shields.io/npm/v/react-mock-children)](https://www.npmjs.com/package/react-mock-children)
[![npm downloads](https://img.shields.io/npm/dm/react-mock-children)](https://www.npmjs.com/package/react-mock-children)
[![CI](https://github.com/evanbernstein/react-mock-children/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/evanbernstein/react-mock-children/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/evanbernstein/react-mock-children)](LICENSE)
[![Renovate enabled](https://img.shields.io/badge/renovate-enabled-brightgreen?logo=renovate)](https://github.com/evanbernstein/react-mock-children/issues/4)

Unit test a React component with its children mocked, and assert on the exact props it passes them.

For React 19 and Vitest 4 or 5, with [Testing Library](https://testing-library.com/docs/react-testing-library/intro/).

## Example

This component asks for confirmation before deleting a file:

```tsx
// DeleteFile.tsx
import {useState} from 'react';
import {ConfirmDialog} from './ConfirmDialog';

export function DeleteFile() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAsking(true)}>
        Delete
      </button>
      {asking && <ConfirmDialog title="Delete this file?" onCancel={() => setAsking(false)} />}
    </>
  );
}
```

Its test mocks the dialog and checks both sides of the conversation:

```tsx
// DeleteFile.test.tsx
import {screen} from '@testing-library/react';
import {mockChildren, setup, triggerCallback} from 'react-mock-children';
import {expect, it} from 'vitest';
import {ConfirmDialog} from './ConfirmDialog';
import {DeleteFile} from './DeleteFile';

mockChildren(ConfirmDialog);

it('asks before deleting, and closes the dialog on cancel', async () => {
  const {user} = setup(<DeleteFile />);
  expect(ConfirmDialog).not.toBeRendered();

  await user.click(screen.getByText('Delete'));
  expect(ConfirmDialog).toBeRenderedWith({
    title: 'Delete this file?',
    onCancel: expect.any(Function),
  });

  triggerCallback(ConfirmDialog, 'onCancel');
  expect(ConfirmDialog).not.toBeRendered();
});
```

## Why unit tests with mocked components?

Mocked unit tests are faster to run and easier to debug than tests without mocks. I believe in a testing pyramid that focuses on mostly mocked unit tests, fewer integration tests, and even fewer end-to-end tests. Both of these argue for that pyramid:

- DORA's recommendation: [Test automation](https://dora.dev/capabilities/test-automation/).
- Google's testing blog. Its first guess at a mix is 70% unit, 20% integration and 10% end-to-end tests: [Just Say No to More End-to-End Tests](https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html).

Testing Library [advises against mocking components](https://testing-library.com/docs/react-testing-library/faq/), so I made my own library for it.

Mocked children can't tell you that the real ones work together, so keep some tests that render the real tree.

## Quick start

Install the package and its peers:

```bash
bun add --dev react-mock-children vitest jsdom @testing-library/react @testing-library/dom @testing-library/user-event
```

Or with npm:

```bash
npm install --save-dev react-mock-children vitest jsdom @testing-library/react @testing-library/dom @testing-library/user-event
```

Add the plugin to your Vitest config. It lets `mockChildren` mock a component without a `vi.mock` call:

```ts
// vitest.config.ts
import {mockChildrenPlugin} from 'react-mock-children/plugin';
import {defineConfig} from 'vitest/config';

export default defineConfig({
  plugins: [mockChildrenPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
  },
});
```

Add the matchers in the setup file. If you use TypeScript, make sure your `tsconfig.json` includes this file, because it also adds the matchers' types:

```ts
// vitest.setup.ts
import 'react-mock-children/vitest';
```

Without `globals: true`, Testing Library doesn't clean up between tests, and children from earlier tests are still found. In that case, call its [`cleanup`](https://testing-library.com/docs/react-testing-library/api/#cleanup) in an `afterEach`.

### Without the plugin

The plugin is optional. If you leave it out of the config, write a `vi.mock` for each child yourself, with the same path as its import:

```diff
- import {expect, it} from 'vitest';
+ import {expect, it, vi} from 'vitest';
  import {ConfirmDialog} from './ConfirmDialog';
  import {DeleteFile} from './DeleteFile';

+ vi.mock('./ConfirmDialog');
  mockChildren(ConfirmDialog);
```

## More examples

These all test a list of files, where each `FileRow` can rename its file:

```tsx
// FileList.tsx
import {useState} from 'react';
import {FileRow} from './FileRow';

export function FileList({rename}: {rename: (from: string, to: string) => Promise<void>}) {
  const [names, setNames] = useState(['notes.txt', 'photo.png']);

  async function handleRename(from: string, to: string) {
    await rename(from, to);
    setNames((current) => current.map((name) => (name === from ? to : name)));
  }

  return names.map((name) => (
    <FileRow key={name} name={name} onRename={(to) => handleRename(name, to)} />
  ));
}
```

```tsx
// FileList.test.tsx
import {act} from '@testing-library/react';
import {getRendered, mockChildren, setup} from 'react-mock-children';
import {expect, it, vi} from 'vitest';
import {FileList} from './FileList';
import {FileRow} from './FileRow';

mockChildren(FileRow);

it('shows every file, in order', () => {
  setup(<FileList rename={vi.fn()} />);
  expect(FileRow).toBeRenderedWithEach([
    {name: 'notes.txt', onRename: expect.any(Function)},
    {name: 'photo.png', onRename: expect.any(Function)},
  ]);
});

it('checks only the names', () => {
  setup(<FileList rename={vi.fn()} />);
  expect(FileRow).toBeRenderedWithEach([
    expect.objectContaining({name: 'notes.txt'}),
    expect.objectContaining({name: 'photo.png'}),
  ]);
});

it('renames one file out of several', async () => {
  const rename = vi.fn().mockResolvedValue(undefined);
  setup(<FileList rename={rename} />);

  const photo = getRendered(FileRow, {name: 'photo.png'});
  await act(() => photo.props.onRename('beach.png'));

  expect(rename).toHaveBeenCalledWith('photo.png', 'beach.png');
  expect(FileRow).toBeRenderedWithEach([
    expect.objectContaining({name: 'notes.txt'}),
    expect.objectContaining({name: 'beach.png'}),
  ]);
});
```

`triggerCallback` needs exactly one instance on the page. With several, pick one with `getRendered` and call its prop inside Testing Library's `act`, as above.

## API

Props, prop names and arguments are typed from the component, so a wrong one is a type error.

### `mockChildren(...components)`

Replaces each component with a stub that records its props and renders its `children`, leaving out any that React can't render, such as a function.

- **Call it at the top level of the test file**, and import both it and the components there. The plugin doesn't see calls inside functions or in shared helper files.
- **The whole module is mocked**, including any other components it exports. For each component, the plugin finds the `import` it came from and adds a `vi.mock` with that path.
- **You can still write a `vi.mock` yourself**, for example to give a module its own factory. Yours is used instead of the plugin's. [Without the plugin](#without-the-plugin), every component needs one.

Function components work, bare or wrapped in `memo` or `forwardRef`.

### Matchers

| Matcher                                           | Passes when                                             |
| ------------------------------------------------- | ------------------------------------------------------- |
| `expect(Card).toBeRendered()`                     | at least one `Card` is on the page                      |
| `expect(Card).not.toBeRendered()`                 | no `Card` is on the page                                |
| `expect(Card).toBeRenderedWith(props)`            | exactly one `Card` is on the page, with these props     |
| `expect(Card).toBeRenderedWithEach([props, ...])` | the `Card`s on the page have these props, in page order |

- **They look at the page as it is now**, not at past renders.
- **All props are compared.** A missing, extra or different prop fails, except that a prop set to `undefined` counts as missing. The same goes for objects inside props.
- **To check less, use Vitest's own helpers**: `expect.any(Function)` for a value you don't want to spell out, or `expect.objectContaining({...})` around the props to check only the ones you name. A failure then shows only those.
- **JSX props can be written out again in the test.** They are compared by type, key and props.
- **A component without `mockChildren` throws**, so a forgotten call can't make `.not.toBeRendered()` pass.
- **`toBeRenderedWith` and `toBeRenderedWithEach` have no `.not` form**, because it would be ambiguous. Use `.not.toBeRendered()`, or `queryRendered` with the props that should be absent.

When props differ, the test fails with a diff of them:

```diff
Error: Expected the props of ConfirmDialog to equal the expected props.

- Expected
+ Received

  {
    "onCancel": [Function onCancel],
-   "title": "Remove this file?",
+   "title": "Delete this file?",
  }
```

### `triggerCallback(component, name, ...args)`

Calls a function prop of the only rendered instance, as the child would, and returns its result. The parent's updates are on the page afterwards. If the callback is async, await it:

```tsx
await triggerCallback(FileRow, 'onRename', 'notes.txt');
```

If the callback makes the page load something with `Suspense` and then keeps working, wait for the loaded content with Testing Library's `findBy` queries.

Don't wrap `triggerCallback` in `act`. It already does that itself, and React logs an error when an async one is awaited inside another `act`.

### `setup(ui, options?)`

Renders the component and returns everything Testing Library's [`render`](https://testing-library.com/docs/react-testing-library/api/#render) does, plus a [`user`](https://testing-library.com/docs/user-event/intro/) to click and type with. The options are those of `render`.

### Queries

Use these to pick one instance out of several, or to look at a few props instead of all of them:

```tsx
const row = getRendered(FileRow, {name: 'notes.txt'});
expect(row.props.selected).toBe(true);
```

| Query                            | No match | One match | Several matches |
| -------------------------------- | -------- | --------- | --------------- |
| `getRendered(Card, props?)`      | throws   | element   | throws          |
| `queryRendered(Card, props?)`    | `null`   | element   | throws          |
| `getAllRendered(Card, props?)`   | throws   | array     | array           |
| `queryAllRendered(Card, props?)` | `[]`     | array     | array           |

`props` narrows the search to instances with at least those props, compared the way the matchers do, except that `undefined` doesn't count as missing. Like the matchers, queries throw for a component without `mockChildren`. The result is the stub's DOM element with the current props on `.props`. An error lists the props of every instance that was rendered.

## License

[MIT](LICENSE)

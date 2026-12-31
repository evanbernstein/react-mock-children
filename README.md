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
import {expect, it, vi} from 'vitest';
import {ConfirmDialog} from './ConfirmDialog';
import {DeleteFile} from './DeleteFile';

vi.mock('./ConfirmDialog');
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

Add the matchers in a setup file. If you use TypeScript, make sure your `tsconfig.json` includes this file, because it also adds the matchers' types:

```ts
// vitest.setup.ts
import 'react-mock-children/vitest';
```

```ts
// vitest.config.ts
import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
  },
});
```

Without `globals: true`, Testing Library doesn't clean up between tests, and children from earlier tests are still found. In that case, call its [`cleanup`](https://testing-library.com/docs/react-testing-library/api/#cleanup) in an `afterEach`.

## API

Props, prop names and arguments are typed from the component, so a wrong one is a type error.

### `mockChildren(...components)`

Replaces each component with a stub that records its props and renders its `children`. Call it at the top level of the test file.

Each component also needs its own `vi.mock('./path')` in the test file, because Vitest only moves that call above the imports if it is written there. `vi.mock` mocks everything the module exports, not only the component.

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

`props` narrows the search to instances with at least those props. The result is the stub's DOM element with the current props on `.props`. An error lists the props of every instance that was rendered.

## License

[MIT](LICENSE)

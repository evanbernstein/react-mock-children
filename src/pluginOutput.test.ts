// @vitest-environment node
import {parseAst} from 'vitest/node';
import packageJson from '../package.json';
import {mockChildrenPlugin} from './plugin';

/** What the plugin uses of Vite: its parser, and its resolver, which finds a file without its extension. */
const viteContext = {
  parse: parseAst,
  resolve: async (path: string) => ({id: path.replace(/\.tsx$/, '')}),
};

/** Runs the plugin on one module, for cases that a test file cannot show about itself. */
const transform = async (code: string, id = 'Card.test.tsx') => {
  const run = mockChildrenPlugin().transform as (
    this: object,
    code: string,
    id: string,
  ) => Promise<{code: string} | undefined>;
  return (await run.call(viteContext, code, id))?.code;
};

const importMockChildren = `import {mockChildren} from 'react-mock-children';`;
const importCard = `import {Card} from './Card';`;

describe('mockChildrenPlugin', () => {
  /** Vitest 5 reuses transformed files until a plugin's name changes, so an upgrade must change it. */
  it('has the package version in its name', () => {
    expect(mockChildrenPlugin().name).toBe(`react-mock-children@${packageJson.version}`);
  });
});

describe('what mockChildrenPlugin adds', () => {
  /** Without Vitest's globals, vi.mock works only in a file that imports vi. */
  it('imports vi when the file does not', async () => {
    const code = `${importMockChildren}${importCard}mockChildren(Card);`;
    expect(await transform(code)).toBe(`import {vi} from 'vitest';vi.mock("./Card");${code}`);
  });

  /** A second import of vi would be a syntax error. */
  it('uses the vi that the file imports', async () => {
    const code = `import {vi} from 'vitest';${importMockChildren}${importCard}mockChildren(Card);`;
    expect(await transform(code)).toBe(`vi.mock("./Card");${code}`);
  });

  /** Vitest cannot run vi.mock early enough with a vi from another module, but it also knows `vitest`. */
  it('leaves a vi from another module alone', async () => {
    const code = `import {vi} from './utilities';${importMockChildren}${importCard}mockChildren(Card);`;
    expect(await transform(code)).toBe(
      `import {vitest} from 'vitest';vitest.mock("./Card");${code}`,
    );
  });

  /** Two components often share a module. */
  it('mocks each module once', async () => {
    const code = `import {vi} from 'vitest';${importMockChildren}import {Card, Row} from './Card';mockChildren(Card);mockChildren(Row);`;
    expect(await transform(code)).toBe(`vi.mock("./Card");${code}`);
  });

  /**
   * A test that mocks the module itself, often with a factory, must keep its own mock. Vitest 4
   * applies two mocks of one module in no fixed order, so the plugin may not add a second.
   */
  it.each([
    ['by path', `vi.mock('./Card', () => ({Card: vi.fn()}));`],
    ['by another path to the same file', `vi.mock('./Card.tsx');`],
    ['by import', `vi.mock(import('./Card'));`],
    ['by awaited import', `vi.mock(await import('./Card'));`],
    ['through the vitest name', `vitest.mock('./Card');`],
    ['in backticks', 'vi.mock(`./Card`);'],
    // Vitest 4 moves a nested call to the top as well, with only a warning.
    ['inside a describe', `describe('Card', () => {vi.mock('./Card');});`],
  ])('adds no mock for a module that the test mocks %s', async (_, writtenMock) => {
    const code = `import {vi, vitest} from 'vitest';${importMockChildren}${importCard}import {Row} from './Row';${writtenMock}mockChildren(Card, Row);`;
    expect(await transform(code)).toBe(`vi.mock("./Row");${code}`);
  });

  /** Both are ordinary ways to import a function. */
  it.each([
    [`import {mockChildren as mock} from 'react-mock-children';`, 'mock(Card);'],
    [`import * as library from 'react-mock-children';`, 'library.mockChildren(Card);'],
  ])('recognizes mockChildren from %s', async (importLine, call) => {
    expect(await transform(`${importLine}${importCard}${call}`)).toContain('vi.mock("./Card");');
  });

  /** Changing files that do not use the library could only cause harm. */
  it.each([
    ['another mockChildren', `import {mockChildren} from './own';${importCard}mockChildren(Card);`],
    ['no call', `${importMockChildren}${importCard}`],
    [
      'a component from the test itself',
      `${importMockChildren}const Card = () => null;mockChildren(Card);`,
    ],
  ])('changes nothing for %s', async (_case, code) => {
    expect(await transform(code)).toBeUndefined();
  });

  /** Vite passes stylesheets through plugins too, and parsing one as JavaScript would fail the test. */
  it('ignores a stylesheet that mentions the library', async () => {
    expect(await transform('/* react-mock-children */ .card {}', 'card.css')).toBeUndefined();
  });
});

// @vitest-environment node
import {parseAst} from 'vitest/node';
import packageJson from '../package.json';
import {mockChildrenPlugin} from './plugin';

/** Runs the plugin on one module, for cases that a test file cannot show about itself. */
const transform = (code: string, id = 'Card.test.tsx') =>
  (
    mockChildrenPlugin().transform as (
      this: object,
      code: string,
      id: string,
    ) => {code: string} | undefined
  ).call({parse: parseAst}, code, id)?.code;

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
  it('imports vi when the file does not', () => {
    const code = `${importMockChildren}${importCard}mockChildren(Card);`;
    expect(transform(code)).toBe(`import {vi} from 'vitest';vi.mock("./Card");${code}`);
  });

  /** A second import of vi would be a syntax error. */
  it('uses the vi that the file imports', () => {
    const code = `import {vi} from 'vitest';${importMockChildren}${importCard}mockChildren(Card);`;
    expect(transform(code)).toBe(`vi.mock("./Card");${code}`);
  });

  /** Vitest cannot run vi.mock early enough with a vi from another module, but it also knows `vitest`. */
  it('leaves a vi from another module alone', () => {
    const code = `import {vi} from './utilities';${importMockChildren}${importCard}mockChildren(Card);`;
    expect(transform(code)).toBe(`import {vitest} from 'vitest';vitest.mock("./Card");${code}`);
  });

  /** Two components often share a module. */
  it('mocks each module once', () => {
    const code = `import {vi} from 'vitest';${importMockChildren}import {Card, Row} from './Card';mockChildren(Card);mockChildren(Row);`;
    expect(transform(code)).toBe(`vi.mock("./Card");${code}`);
  });

  /** Both are ordinary ways to import a function. */
  it.each([
    [`import {mockChildren as mock} from 'react-mock-children';`, 'mock(Card);'],
    [`import * as library from 'react-mock-children';`, 'library.mockChildren(Card);'],
  ])('recognizes mockChildren from %s', (importLine, call) => {
    expect(transform(`${importLine}${importCard}${call}`)).toContain('vi.mock("./Card");');
  });

  /** Changing files that do not use the library could only cause harm. */
  it.each([
    ['another mockChildren', `import {mockChildren} from './own';${importCard}mockChildren(Card);`],
    ['no call', `${importMockChildren}${importCard}`],
    [
      'a component from the test itself',
      `${importMockChildren}const Card = () => null;mockChildren(Card);`,
    ],
  ])('changes nothing for %s', (_case, code) => {
    expect(transform(code)).toBeUndefined();
  });

  /** Vite passes stylesheets through plugins too, and parsing one as JavaScript would fail the test. */
  it('ignores a stylesheet that mentions the library', () => {
    expect(transform('/* react-mock-children */ .card {}', 'card.css')).toBeUndefined();
  });
});

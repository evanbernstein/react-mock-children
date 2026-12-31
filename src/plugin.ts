import {readFileSync} from 'node:fs';
import type {Plugin} from 'vitest/config';

/** Where a name in a module comes from. `imported` is '*' for a namespace import. */
type ImportedName = {source: string; imported: string};

/** The syntax tree nodes the plugin reads. Vite's versions type the tree differently, so it has its own. */
type Node = {type: string};
type Identifier = Node & {name: string};
type MemberExpression = Node & {object: Node; property: Node};
type CallExpression = Node & {callee: Node; arguments: Node[]};
type ImportExpression = Node & {source: Node};
type AwaitExpression = Node & {argument: Node};
type Literal = Node & {value: unknown};
type TemplateLiteral = Node & {quasis: {value: {cooked: string}}[]};
type ImportSpecifier = Node & {local: Identifier; imported?: Identifier};
type ImportDeclaration = Node & {source: {value: string}; specifiers: ImportSpecifier[]};

/** Read from the file, because package.json is outside the folder that the build compiles. */
const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** Matches module ids of JavaScript and TypeScript files, with or without Vite's query. */
const scriptFile = /\.[cm]?[jt]sx?(\?|$)/;

/**
 * Lets a test write only `mockChildren(Card)`: adds the `vi.mock` for the module each component is
 * imported from. Vitest moves vi.mock above the imports only when it finds the call in the test
 * file, so mockChildren cannot make that call itself.
 */
export function mockChildrenPlugin(): Plugin {
  return {
    // Vitest 5 caches transformed files by plugin name, so the version keeps an upgrade from reusing
    // what an older version of this plugin wrote.
    name: `react-mock-children@${version}`,
    // Without `enforce`, this runs after TypeScript and JSX are compiled, so `parse` can read the
    // file, and before Vitest moves the vi.mock calls.
    async transform(code, id) {
      if (!scriptFile.test(id) || !code.includes('react-mock-children')) return;
      const body = this.parse(code).body as Node[];
      const importedNames = findImportedNames(body);
      // Resolved, because one file can be reached by several paths.
      const resolve = async (path: string) => (await this.resolve(path, id))?.id ?? path;
      const writtenMocks = new Set(await Promise.all(findWrittenMocks(body).map(resolve)));
      const modules: string[] = [];
      for (const path of findMockedModules(body, importedNames)) {
        if (!writtenMocks.has(await resolve(path))) modules.push(path);
      }
      if (modules.length === 0) return;
      // Vitest only moves calls on its own `vi` or `vitest`, so a `vi` from another module won't do.
      const viSource = importedNames.get('vi')?.source;
      const name = viSource === undefined || viSource === 'vitest' ? 'vi' : 'vitest';
      const importName =
        importedNames.get(name)?.source === 'vitest' ? '' : `import {${name}} from 'vitest';`;
      const mocks = modules.map((path) => `${name}.mock(${JSON.stringify(path)});`).join('');
      // On the first line, so that errors still point at the right lines of the test.
      return {code: `${importName}${mocks}${code}`, map: null};
    },
  };
}

/** Maps each name the module imports to where it comes from. */
function findImportedNames(body: Node[]): Map<string, ImportedName> {
  const importedNames = new Map<string, ImportedName>();
  for (const statement of body) {
    if (statement.type !== 'ImportDeclaration') continue;
    const {source, specifiers} = statement as ImportDeclaration;
    for (const {type, local, imported} of specifiers) {
      const name = type === 'ImportNamespaceSpecifier' ? '*' : (imported?.name ?? 'default');
      importedNames.set(local.name, {source: source.value, imported: name});
    }
  }
  return importedNames;
}

/** Finds the calls that are statements of their own at the top level of the module. */
function findTopLevelCalls(body: Node[]): CallExpression[] {
  return body
    .filter((statement) => statement.type === 'ExpressionStatement')
    .map((statement) => (statement as Node & {expression: Node}).expression)
    .filter((expression) => expression.type === 'CallExpression') as CallExpression[];
}

/** Finds the modules that the components in top-level mockChildren calls are imported from. */
function findMockedModules(body: Node[], importedNames: Map<string, ImportedName>): Set<string> {
  const modules = new Set<string>();
  for (const call of findTopLevelCalls(body)) {
    if (!isMockChildren(call.callee, importedNames)) continue;
    for (const component of call.arguments) {
      const source = importedNames.get(rootName(component))?.source;
      if (source !== undefined) modules.add(source);
    }
  }
  return modules;
}

/**
 * Finds the paths that the test passes to vi.mock itself. It must keep its own mock, and Vitest 4
 * applies two mocks of one module in no fixed order. Searches nested code too, because Vitest 4 also
 * moves a call from there to the top.
 */
function findWrittenMocks(tree: unknown): string[] {
  if (typeof tree !== 'object' || tree === null) return [];
  const nested = Object.values(tree).flatMap(findWrittenMocks);
  const {type, callee, arguments: [module] = []} = tree as Partial<CallExpression>;
  if (type !== 'CallExpression' || !callee || !module) return nested;
  const {property} = callee as Partial<MemberExpression>;
  if (!['vi', 'vitest'].includes(rootName(callee))) return nested;
  if ((property as Identifier | undefined)?.name !== 'mock') return nested;
  const path = fixedText(importedPath(module));
  return path === undefined ? nested : [path, ...nested];
}

/** The path in `import('./Card')`, awaited or not, or the node itself when it is no import. */
function importedPath(node: Node): Node {
  if (node.type === 'AwaitExpression') return importedPath((node as AwaitExpression).argument);
  return node.type === 'ImportExpression' ? (node as ImportExpression).source : node;
}

/** The text of a string or of a template without expressions, or undefined for anything else. */
function fixedText(node: Node): string | undefined {
  if (node.type === 'TemplateLiteral') {
    const {quasis} = node as TemplateLiteral;
    return quasis.length === 1 ? quasis[0]?.value.cooked : undefined;
  }
  const {value} = node as Literal;
  return typeof value === 'string' ? value : undefined;
}

/** Recognizes this library's mockChildren under any name it is imported by. */
function isMockChildren(callee: Node, importedNames: Map<string, ImportedName>): boolean {
  const origin = importedNames.get(rootName(callee));
  if (origin?.source !== 'react-mock-children') return false;
  if (origin.imported !== '*') return origin.imported === 'mockChildren';
  const {property} = callee as MemberExpression;
  return (property as Identifier | undefined)?.name === 'mockChildren';
}

/** The name an expression such as `Card` or `cards.Card` starts from, or '' for anything else. */
function rootName(node: Node): string {
  if (node.type === 'MemberExpression') return rootName((node as MemberExpression).object);
  return node.type === 'Identifier' ? (node as Identifier).name : '';
}

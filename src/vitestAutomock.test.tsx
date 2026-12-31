import {Greeting} from './__fixtures__/Greeting';

vi.mock('./__fixtures__/Greeting');

/**
 * Documents the two Vitest behaviors react-mock-children depends on that no other test covers:
 * an automocked component is a mock function, and it keeps its original name.
 */
describe('Vitest automock of a React component', () => {
  /** Documents that an automocked component is recognized as a mock function. */
  it('is a mock function', () => {
    expect(vi.isMockFunction(Greeting)).toBe(true);
  });

  /** Documents that the automocked function keeps its original name, and records that its mock name is the generic vi.fn(), not the component name. */
  it('keeps its original function name', () => {
    expect(Greeting.name).toBe('Greeting');
    expect(vi.mocked(Greeting).getMockName()).toBe('vi.fn()');
  });
});

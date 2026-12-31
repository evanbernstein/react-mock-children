import {configDefaults, defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    // Worktrees under .claude hold copies of the tests, which must not run as part of this checkout.
    exclude: [...configDefaults.exclude, '.claude/**'],
    environment: 'jsdom',
    clearMocks: true,
    mockReset: true,
    globals: true,
    setupFiles: ['react-mock-children/vitest'],
  },
});

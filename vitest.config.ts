import {configDefaults, defineConfig} from 'vitest/config';
import {mockChildrenPlugin} from './src/plugin.ts';

export default defineConfig({
  plugins: [mockChildrenPlugin()],
  // Lets the plugin's own test import the library by the name the plugin looks for.
  resolve: {tsconfigPaths: true},
  test: {
    // Worktrees under .claude hold copies of the tests, which must not run as part of this checkout.
    exclude: [...configDefaults.exclude, '.claude/**'],
    environment: 'jsdom',
    clearMocks: true,
    mockReset: true,
    globals: true,
    setupFiles: ['./src/vitest.ts'],
  },
});
